from uuid import uuid4

from sqlalchemy import select


def test_seed_reproduces_business_results(api):
    def play():
        api.post("/api/game/reset", json={"confirm": True}).raise_for_status()
        state = api.get("/api/game").json()
        url = f"/api/stores/{state['store']['id']}"
        for pid in [1, 2]:
            result = api.post(
                url + "/automation/rules",
                json={"product_id": pid, "threshold": 4, "batch": 12, "active": True},
            )
            result.raise_for_status()
        response = api.post("/api/game/simulate", json={"days": 5, "seed": 154})
        response.raise_for_status()
        return response.json()["summary"], api.get("/api/analytics").json()

    assert play() == play()


def test_reset_boundary_inside_same_day(api, store):
    api.post("/api/game/simulate", json={"days": 2, "seed": 3}).raise_for_status()
    api.post(store + "/customers/generate").raise_for_status()
    api.post(store + "/adaptation/reset", json={"confirm": True}).raise_for_status()
    api.post(store + "/customers/generate").raise_for_status()
    api.post("/api/game/next-day").raise_for_status()
    event = api.get(store + "/adaptation?product_id=1").json()["events"][0]
    assert 1 <= event["evidence"]["samples"] <= 3
    assert event["current"] == 1 and event["evidence"]["boundary"] > 0


def test_reconciliation_detects_positive_discrepancies(api, store):
    from app.db import Sessions
    from app.models import Game, Inventory, Store

    sid = int(store.rsplit("/", 1)[1])
    # Deliberately corrupt only this test's dedicated database to exercise diagnostics.
    with Sessions.begin() as db:
        db.scalar(select(Game).with_for_update())
        db.get(Store, sid).balance += 1
        db.get(Inventory, (sid, 1)).qty += 1
    result = api.get(store + "/reconciliation").json()
    assert result == {
        "ok": False,
        "balance": 3000001,
        "ledger": 3000000,
        "differences": [{"product_id": 1, "qty": 1, "ledger": 0}],
    }


def test_rule_capacity_rejection_is_explained(api, store):
    response = api.post(
        store + "/automation/rules",
        json={"product_id": 1, "threshold": 5, "batch": 121, "active": True},
    )
    response.raise_for_status()
    api.post(f"/api/automation/rules/{response.json()['id']}/run").raise_for_status()
    report = api.get(store + "/automation").json()["events"][0]
    assert report["before"] == report["after"] == report["cost"] == 0
    assert "места" in report["reason"] and report["operation_id"] is None


def test_guarded_commands_and_scope(api, store):
    before = api.get("/api/game").json()
    for path in ["/api/game/reset", store + "/adaptation/reset"]:
        assert api.post(path, json={"confirm": False}).status_code == 422
    assert api.post("/api/game/simulate", json={"days": 31}).status_code == 422
    assert api.post(store + "/upgrade").status_code == 409
    assert api.get("/api/game?store_id=2147483647").status_code == 404
    assert api.get("/api/game").json() == before


def test_concurrent_duplicate_command(api, store):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier

    barrier = Barrier(2)
    key = {"Idempotency-Key": str(uuid4())}

    def send(_):
        barrier.wait(timeout=10)
        return api.post(
            store + "/purchases", json={"items": [{"product_id": 1, "qty": 2}]}, headers=key
        )

    with ThreadPoolExecutor(2) as executor:
        left, right = executor.map(send, range(2))
    assert left.is_success and left.json() == right.json()
    assert api.get("/api/game").json()["inventory"][0]["qty"] == 2
