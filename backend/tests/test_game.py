from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from uuid import uuid4

import pytest
from sqlalchemy import event
from sqlalchemy.exc import IntegrityError


def basket(*items):
    return {"items": [{"product_id": p, "qty": q} for p, q in items]}


def post(api, path, data=None):
    response = api.post(path, json=data)
    assert response.status_code == 200, response.text
    return response.json()


def state(api):
    return api.get("/api/game").json()


def history(api, store):
    return api.get(store + "/operations?size=100").json()


def test_basket_accounting_and_historical_prices(api, store):
    s = state(api)
    assert (s["day"], s["store"]["balance"], len(s["inventory"])) == (1, 3000000, 24)
    post(api, store + "/purchases", basket((1, 4), (2, 2)))
    assert state(api)["store"]["balance"] == 3000000 - 4 * 3400 - 2 * 6800
    sale = post(api, store + "/sales", basket((1, 2), (2, 1)))
    assert api.patch(store + "/inventory/1/price", json={"price": 12345}).is_success
    detail = api.get("/api/operations/" + str(sale["id"])).json()
    assert [i["price"] for i in detail["items"]] == [5500, 9800]
    assert [i["stock_delta"] for i in detail["items"]] == [-2, -1]
    assert api.get(store + "/reconciliation").json()["ok"]
    metrics = api.get("/api/analytics").json()["metrics"]
    assert (
        metrics["revenue"] == 20800 and metrics["cost_sold"] == 13600 and metrics["gross"] == 7200
    )


@pytest.mark.parametrize(
    "route,data,status",
    [
        ("purchases", basket((1, 121)), 409),
        ("purchases", basket((9, 1)), 409),
        ("sales", basket((1, 1)), 409),
        ("purchases", basket((1, -1)), 422),
        ("purchases", basket((1, 1), (1, 2)), 422),
        ("withdrawals", {"amount": 3000001}, 409),
    ],
)
def test_rejections_are_atomic(api, store, route, data, status):
    baseline = state(api)
    assert api.post(store + "/" + route, json=data).status_code == status
    assert state(api) == baseline
    assert history(api, store)["total"] == 1


def test_no_partial_sale(api, store):
    post(api, store + "/purchases", basket((1, 1)))
    assert api.post(store + "/sales", json=basket((1, 1), (2, 1))).status_code == 409
    assert state(api)["inventory"][0]["qty"] == 1


def test_transaction_rolls_back_after_header_insert(api, store):
    from app.models import Item

    def fail(*args):
        raise RuntimeError("injected failure before item insert")

    baseline = state(api)
    event.listen(Item, "before_insert", fail)
    try:
        with pytest.raises(RuntimeError):
            api.post(store + "/purchases", json=basket((1, 1)))
    finally:
        event.remove(Item, "before_insert", fail)
    assert state(api) == baseline
    assert history(api, store)["total"] == 1


def test_final_unit_concurrent_sessions(api, store):
    post(api, store + "/purchases", basket((1, 1)))
    barrier = Barrier(2)

    def buy_last(_):
        barrier.wait(timeout=10)
        return api.post(store + "/sales", json=basket((1, 1))).status_code

    with ThreadPoolExecutor(2) as executor:
        assert sorted(executor.map(buy_last, range(2))) == [200, 409]
    assert state(api)["inventory"][0]["qty"] == 0
    assert api.get(store + "/reconciliation").json()["ok"]


def test_idempotency_and_customer_replay(api, store):
    key = {"Idempotency-Key": str(uuid4())}
    first = api.post(store + "/purchases", json=basket((1, 1)), headers=key)
    retry = api.post(store + "/purchases", json=basket((1, 1)), headers=key)
    assert first.json() == retry.json()
    assert api.post(store + "/purchases", json=basket((2, 1)), headers=key).status_code == 409
    url = store + "/customers/" + str(state(api)["customer"]["id"]) + "/serve"
    post(api, url)
    assert api.post(url).status_code == 409
    assert history(api, store)["total"] == 3


def test_automation_reuses_trade_and_records_failures(api, store):
    rid = post(
        api,
        store + "/automation/rules",
        {"product_id": 1, "threshold": 2, "batch": 5, "active": True},
    )["id"]
    run = f"/api/automation/rules/{rid}/run"
    post(api, run)
    post(api, store + "/sales", basket((1, 4)))
    report = api.get(store + "/automation").json()
    assert [(e["before"], e["after"]) for e in report["events"]] == [(1, 6), (0, 5)]
    assert sum(o["source"] == "AUTOMATION" for o in history(api, store)["items"]) == 2
    post(api, store + "/withdrawals", {"amount": state(api)["store"]["balance"]})
    assert api.post(store + "/purchases", json=basket((1, 1))).status_code == 409
    edit = store + f"/automation/rules/{rid}"
    rule = {"product_id": 1, "threshold": 7, "batch": 5, "active": True}
    assert api.put(edit, json=rule).is_success
    post(api, run)
    assert "Недостаточно денег" in api.get(store + "/automation").json()["events"][0]["reason"]
    assert api.put(edit, json={**rule, "active": False}).is_success
    post(api, run)
    assert "отключено" in api.get(store + "/automation").json()["events"][0]["reason"]
    assert api.delete(f"/api/automation/rules/{rid}").is_success
    assert api.get(store + "/automation").json()["events"][0]["rule_id"] is None


def test_simulate_reset_growth_network_and_filters(api, store):
    for pid in [1, 2, 3]:
        rid = post(
            api,
            store + "/automation/rules",
            {"product_id": pid, "threshold": 6, "batch": 15, "active": True},
        )["id"]
        post(api, f"/api/automation/rules/{rid}/run")
    summary = post(api, "/api/game/simulate", {"days": 7, "seed": 42})["summary"]
    assert summary["customers"] >= 56 and summary["sales"] > 20 and summary["changes"] > 0
    log = history(api, store)
    assert any(p["multiplier"] != 1 for p in state(api)["inventory"])
    post(api, store + "/adaptation/reset", {"confirm": True})
    assert all(p["multiplier"] == 1 for p in state(api)["inventory"])
    assert history(api, store) == log
    post(api, "/api/game/next-day")
    assert all(p["observations"] == 0 for p in state(api)["inventory"])
    assert (
        api.get(store + "/adaptation?product_id=1").json()["events"][0]["evidence"]["samples"] == 0
    )
    post(api, store + "/upgrade")
    old = api.get("/api/analytics").json()["metrics"]
    second = post(api, store + "/branches", {"name": "Второй магазин"})["id"]
    new = api.get("/api/analytics").json()["metrics"]
    assert new["balance"] == old["balance"] - 700000
    assert new["development"] - old["development"] == 700000 and new["revenue"] == old["revenue"]
    credit = api.get(f"/api/stores/{second}/operations").json()["items"][0]
    debit = api.get("/api/operations/" + str(credit["related_id"])).json()
    assert debit["delta"] == -credit["delta"] == -500000 and debit["related_id"] == credit["id"]
    post(api, store + "/withdrawals", {"amount": 10000})
    assert api.get("/api/analytics").json()["metrics"]["personal"] == 10000
    assert all(
        api.get(f"/api/stores/{s['id']}/reconciliation").json()["ok"] for s in state(api)["stores"]
    )
    page = api.get(
        store + "/operations",
        params={
            "size": 2,
            "page": 2,
            "search": "Батон",
            "kind": "SALE",
            "source": "SIMULATION",
            "product_id": 1,
            "first": 1,
            "last": 7,
        },
    ).json()
    assert page["total"] > 2 and all(i["kind"] == "SALE" for i in page["items"])


def test_database_constraints(api, store):
    from app.db import Sessions
    from app.models import Store, Inventory

    sid = state(api)["store"]["id"]
    for model, attr in [(Store, "balance"), (Inventory, "qty")]:
        with pytest.raises(IntegrityError), Sessions.begin() as db:
            row = db.get(Store, sid) if model is Store else db.get(Inventory, (sid, 1))
            setattr(row, attr, -1)
    assert api.get(store + "/reconciliation").json()["ok"]


def test_restart_preserves_data(api, store):
    from app.db import engine
    from app.main import app
    from fastapi.testclient import TestClient

    post(api, store + "/purchases", basket((1, 11)))
    before = state(api)
    engine.dispose()
    with TestClient(app) as reopened:
        assert state(reopened) == before
