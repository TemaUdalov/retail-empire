import hashlib
import random
from collections.abc import Callable, Iterator
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Query, Request
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from . import reports, views
from .db import Sessions
from .economy import require
from .models import Customer, Game, Operation, Receipt, Rule, Store
from .schemas import Amount, Basket, Confirm, NewStore, Price, Result, RuleInput, Simulation
from .simulation import adaptation, close_customer, customer_lines, generate, simulate, waiting
from .trading import Counter, lookup, new_game, post

router = APIRouter(prefix="/api")


def reader() -> Iterator[Session]:
    with Sessions() as db:
        db.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY"))
        yield db


Db = Annotated[Session, Depends(reader)]


async def signature(request: Request, idempotency_key: Annotated[UUID | None, Header()] = None):
    body = await request.body()
    digest = hashlib.sha256(request.method.encode() + request.url.path.encode() + body).hexdigest()
    return str(idempotency_key) if idempotency_key else None, digest


def writer(identity=Depends(signature)):
    def execute(action: Callable[[Session, Game], Result]) -> Result:
        key, digest = identity
        with Sessions.begin() as db:
            game = db.scalar(select(Game).where(Game.id == 1).with_for_update())
            if key and (receipt := db.get(Receipt, key)):
                require(
                    receipt.fingerprint == digest,
                    "Ключ запроса уже использован для другого действия",
                )
                return Result.model_validate(receipt.response)
            result = action(db, game)
            if key:
                db.add(Receipt(key=key, fingerprint=digest, response=result.model_dump()))
            return result

    return execute


Write = Annotated[Callable, Depends(writer)]
Page = Annotated[int, Query(ge=1, le=1_000_000)]
Day = Annotated[int, Query(ge=1, le=2_000_000_000)]


@router.get("/game", response_model=views.Snapshot)
def game_state(db: Db, store_id: int | None = None):
    sid = (
        store_id
        if store_id is not None
        else db.scalar(select(Store.id).order_by(Store.id).limit(1))
    )
    return reports.snapshot(Counter(db, db.get(Game, 1), sid))


@router.post("/game/reset")
def reset(data: Confirm, write: Write) -> Result:
    def perform(db, game):
        new_game(db, game)
        return Result(message="Начата новая игра")

    return write(perform)


@router.post("/game/simulate")
def simulation(data: Simulation, write: Write) -> Result:
    return write(
        lambda db, g: Result(
            message=f"Завершено игровых дней: {data.days}",
            summary=simulate(db, g, data.days, data.seed),
        )
    )


@router.post("/game/next-day")
def next_day(write: Write) -> Result:
    return write(
        lambda db, g: Result(
            message="Торговый день завершён",
            summary=simulate(db, g, 1, None, generate_traffic=False),
        )
    )


@router.post("/stores/{sid}/purchases")
def purchase(sid: int, data: Basket, write: Write) -> Result:
    return write(
        lambda db, g: Result(
            message="Поставка принята на склад",
            id=Counter(db, g, sid)
            .trade({i.product_id: i.qty for i in data.items}, buy=True, source="MANUAL")
            .id,
        )
    )


@router.post("/stores/{sid}/sales")
def sale(sid: int, data: Basket, write: Write) -> Result:
    return write(
        lambda db, g: Result(
            message="Продажа проведена",
            id=Counter(db, g, sid)
            .trade({i.product_id: i.qty for i in data.items}, buy=False, source="MANUAL")
            .id,
        )
    )


@router.patch("/stores/{sid}/inventory/{pid}/price")
def change_price(sid: int, pid: int, data: Price, write: Write) -> Result:
    def perform(db, g):
        counter = Counter(db, g, sid)
        counter.validate_product(pid)
        counter.stock[pid].price = data.price
        return Result(message="Новая цена сохранена")

    return write(perform)


@router.post("/stores/{sid}/withdrawals")
def withdraw(sid: int, data: Amount, write: Write) -> Result:
    return write(
        lambda db, g: Result(
            message="Деньги переведены игроку",
            id=post(
                db,
                lookup(db, Store, sid),
                g.day,
                "WITHDRAWAL",
                -data.amount,
                "MANUAL",
                "Вывод игроку",
            ).id,
        )
    )


@router.post("/stores/{sid}/customers/generate")
def next_customer(sid: int, write: Write) -> Result:
    def perform(db, g):
        counter = Counter(db, g, sid)
        if previous := waiting(counter):
            close_customer(
                counter, previous, customer_lines(counter, previous), partial=False, skipped=True
            )
        c, _ = generate(counter, random.Random())
        return Result(message=f"{c.name} подходит к кассе", id=c.id)

    return write(perform)


@router.post("/stores/{sid}/customers/{cid}/serve")
def serve(sid: int, cid: int, write: Write) -> Result:
    def perform(db, g):
        counter = Counter(db, g, sid)
        c = lookup(db, Customer, cid)
        close_customer(counter, c, customer_lines(counter, c), partial=False)
        return Result(
            message="Покупатель обслужен"
            + (f" · Автозакупок: {counter.auto_count}" if counter.auto_count else ""),
            id=c.operation_id,
        )

    return write(perform)


@router.post("/stores/{sid}/upgrade")
def upgrade(sid: int, write: Write) -> Result:
    return write(
        lambda db, g: Result(message="Ларёк стал магазином", id=Counter(db, g, sid).grow().id)
    )


@router.post("/stores/{sid}/branches")
def branch(sid: int, data: NewStore, write: Write) -> Result:
    return write(
        lambda db, g: Result(
            message="Новая точка открыта", id=Counter(db, g, sid).grow(data.name).id
        )
    )


@router.post("/stores/{sid}/automation/rules")
def add_rule(sid: int, data: RuleInput, write: Write) -> Result:
    return write(
        lambda db, g: Result(
            message="Правило создано", id=Counter(db, g, sid).save_rule(data, None).id
        )
    )


@router.put("/stores/{sid}/automation/rules/{rid}")
def update_rule(sid: int, rid: int, data: RuleInput, write: Write) -> Result:
    return write(
        lambda db, g: Result(
            message="Правило обновлено", id=Counter(db, g, sid).save_rule(data, rid).id
        )
    )


@router.post("/automation/rules/{rid}/run")
def run_rule(rid: int, write: Write) -> Result:
    def perform(db, g):
        r = lookup(db, Rule, rid)
        return Result(message=Counter(db, g, r.store_id).run_rule(r))

    return write(perform)


@router.delete("/automation/rules/{rid}")
def remove_rule(rid: int, write: Write) -> Result:
    def perform(db, g):
        db.delete(lookup(db, Rule, rid))
        return Result(message="Правило удалено")

    return write(perform)


@router.post("/stores/{sid}/adaptation/reset")
def reset_demand(sid: int, data: Confirm, write: Write) -> Result:
    def perform(db, g):
        adaptation(Counter(db, g, sid), reset=True)
        return Result(message="Базовые веса восстановлены")

    return write(perform)


@router.get("/stores/{sid}/operations", response_model=views.OperationPage)
def history(
    db: Db,
    sid: int,
    page: Page = 1,
    size: Annotated[int, Query(ge=1, le=100)] = 20,
    search: str = "",
    kind: str = "",
    source: str = "",
    first: Day = 1,
    last: Day = 2_000_000_000,
    minimum: Annotated[int, Query(ge=0)] = 0,
    maximum: Annotated[int, Query(ge=0)] = 9_000_000_000_000_000,
    ascending: bool = False,
    product_id: int | None = None,
):
    return reports.operations(
        db,
        sid,
        page,
        size,
        search,
        kind,
        source,
        first,
        last,
        minimum,
        maximum,
        ascending,
        product_id,
    )


@router.get("/operations/{oid}", response_model=views.OperationView)
def detail(oid: int, db: Db):
    return reports.operation_views(db, [lookup(db, Operation, oid)])[0]


@router.get("/analytics", response_model=views.Analytics)
def analytics(db: Db, store_id: int | None = None, first: Day = 1, last: Day = 2_000_000_000):
    return reports.analytics(db, store_id, first, last)


@router.get("/stores/{sid}/reconciliation", response_model=views.Reconciliation)
def reconciliation(sid: int, db: Db):
    return reports.reconcile(db, sid)


@router.get("/stores/{sid}/automation", response_model=views.RuleReport)
def rules(sid: int, db: Db, page: Page = 1):
    return reports.rule_report(db, sid, page)


@router.get("/stores/{sid}/adaptation", response_model=views.DemandReport)
def demand(sid: int, db: Db, product_id: int | None = None, page: Page = 1):
    return reports.demand_report(db, sid, product_id, page)
