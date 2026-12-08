from collections import defaultdict
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from .models import (
    AdaptationEvent,
    AutomationEvent,
    Customer,
    Inventory,
    Item,
    Operation,
    Product,
    RequestLine,
    Rule,
    Store,
)
from .economy import development, finance
from .trading import Counter, lookup
from .simulation import customer_lines, waiting


def fields(row, *names):
    return {name: getattr(row, name) for name in names}


def store_view(s: Store) -> dict:
    return fields(s, "id", "name", "balance", "capacity", "level")


def inventory_view(counter: Counter) -> list[dict]:
    rows = []
    for p in counter.products.values():
        i = counter.stock[p.id]
        rows.append(
            {
                **fields(p, "id", "name", "category", "cost", "base", "level", "icon"),
                **fields(i, "qty", "price", "multiplier", "observations", "updated_day"),
                "available": p.level <= counter.store.level,
                "value": p.cost * i.qty,
            }
        )
    return rows


def snapshot(counter: Counter) -> dict:
    c = waiting(counter)
    customer = None
    if c:
        customer = {
            **fields(c, "id", "name"),
            "items": [
                {
                    **fields(line, "product_id", "requested"),
                    "name": counter.products[line.product_id].name,
                }
                for line in customer_lines(counter, c)
            ],
        }
    return {
        "day": counter.game.day,
        "stage": counter.game.stage,
        "stores": [store_view(s) for s in counter.db.scalars(select(Store).order_by(Store.id))],
        "store": store_view(counter.store),
        "inventory": inventory_view(counter),
        "customer": customer,
        "development": development(counter.store.level, counter.game.day, counter.store.balance),
    }


def operation_views(db: Session, ops: list[Operation]) -> list[dict]:
    lines = defaultdict(list)
    if ops:
        for line, name in db.execute(
            select(Item, Product.name)
            .join(Product)
            .where(Item.operation_id.in_([o.id for o in ops]))
            .order_by(Item.id)
        ):
            lines[line.operation_id].append(
                {
                    **fields(line, "product_id", "qty", "price", "cost", "stock_delta", "total"),
                    "name": name,
                }
            )
    return [
        {
            **fields(
                o,
                "id",
                "store_id",
                "day",
                "kind",
                "source",
                "delta",
                "amount",
                "note",
                "related_id",
            ),
            "created": o.created.isoformat(),
            "items": lines[o.id],
        }
        for o in ops
    ]


def operations(
    db: Session,
    sid: int,
    page: int,
    size: int,
    search: str,
    kind: str,
    source: str,
    first: int,
    last: int,
    minimum: int,
    maximum: int,
    ascending: bool,
    product_id: int | None,
) -> dict:
    lookup(db, Store, sid)
    q = select(Operation).where(
        Operation.store_id == sid,
        Operation.day.between(first, last),
        Operation.amount.between(minimum, maximum),
    )
    if kind:
        q = q.where(Operation.kind == kind)
    if source:
        q = q.where(Operation.source == source)
    if search:
        pattern = f"%{search}%"
        matching = select(Item.operation_id).join(Product).where(Product.name.ilike(pattern))
        q = q.where(or_(Operation.note.ilike(pattern), Operation.id.in_(matching)))
    if product_id:
        q = q.where(
            Operation.id.in_(select(Item.operation_id).where(Item.product_id == product_id))
        )
    total = db.scalar(select(func.count()).select_from(q.subquery()))
    ops = list(
        db.scalars(
            q.order_by(Operation.id.asc() if ascending else Operation.id.desc())
            .limit(size)
            .offset((page - 1) * size)
        )
    )
    return {"total": total, "page": page, "items": operation_views(db, ops)}


def analytics(db: Session, sid: int | None, first: int, last: int) -> dict:
    if sid is not None:
        lookup(db, Store, sid)
    scope = [Operation.store_id == sid] if sid is not None else []
    window = [*scope, Operation.day.between(first, last)]
    groups = db.execute(
        select(Operation.day, Operation.kind, func.sum(Operation.delta), func.count())
        .where(*window)
        .group_by(Operation.day, Operation.kind)
        .order_by(Operation.day)
    ).all()
    daily = defaultdict(
        lambda: dict(
            revenue=0, purchases=0, development=0, withdrawn=0, cost_sold=0, sales=0, delta=0
        )
    )
    for day, kind, delta, count in groups:
        d = daily[day]
        d["delta"] += int(delta)
        if kind == "SALE":
            d["revenue"] += int(delta)
            d["sales"] += count
        elif kind == "PURCHASE":
            d["purchases"] -= int(delta)
        elif kind in ("UPGRADE", "STORE_OPENING"):
            d["development"] -= int(delta)
        elif kind == "WITHDRAWAL":
            d["withdrawn"] -= int(delta)
    costs = db.execute(
        select(Operation.day, func.sum(Item.qty * Item.cost))
        .join(Item)
        .where(*window, Operation.kind == "SALE")
        .group_by(Operation.day)
    )
    for day, cost in costs:
        daily[day]["cost_sold"] = int(cost)
    balance = int(
        db.scalar(select(func.sum(Operation.delta)).where(*scope, Operation.day < first)) or 0
    )
    timeline = []
    totals = dict(revenue=0, purchases=0, development=0, withdrawn=0, cost_sold=0, sales=0)
    for day, d in sorted(daily.items()):
        balance += d["delta"]
        timeline.append(
            {
                "day": day,
                "revenue": d["revenue"],
                "expenses": d["purchases"] + d["development"],
                "gross": d["revenue"] - d["cost_sold"],
                "balance": balance,
            }
        )
        for key in totals:
            totals[key] += d[key]
    totals.update(
        finance(
            totals["revenue"],
            totals["cost_sold"],
            totals["sales"],
            totals["purchases"],
            totals["development"],
        )
    )
    store_scope = [Store.id == sid] if sid is not None else []
    stock_scope = [Inventory.store_id == sid] if sid is not None else []
    c_scope = [Customer.store_id == sid] if sid is not None else []
    closed = [*c_scope, Customer.day.between(first, last), Customer.status != "waiting"]
    top = db.execute(
        select(Product.name, func.sum(Item.qty).label("quantity"))
        .select_from(Item)
        .join(Product)
        .join(Operation)
        .where(*window, Operation.kind == "SALE")
        .group_by(Product.name)
        .order_by(func.sum(Item.qty).desc(), Product.name)
        .limit(5)
    )
    totals.update(
        balance=int(db.scalar(select(func.sum(Store.balance)).where(*store_scope)) or 0),
        stock_value=int(
            db.scalar(
                select(func.sum(Inventory.qty * Product.cost)).join(Product).where(*stock_scope)
            )
            or 0
        ),
        personal=-int(
            db.scalar(select(func.sum(Operation.delta)).where(Operation.kind == "WITHDRAWAL")) or 0
        ),
        customers=db.scalar(select(func.count(Customer.id)).where(*closed)),
        unmet=int(
            db.scalar(
                select(func.sum(RequestLine.requested - RequestLine.sold))
                .join(Customer)
                .where(*closed)
            )
            or 0
        ),
    )
    return {
        "metrics": totals,
        "daily": timeline,
        "popular": [{"name": name, "qty": int(n)} for name, n in top],
    }


def reconcile(db: Session, sid: int) -> dict:
    store = lookup(db, Store, sid)
    recorded = int(
        db.scalar(select(func.sum(Operation.delta)).where(Operation.store_id == sid)) or 0
    )
    ledger = dict(
        db.execute(
            select(Item.product_id, func.sum(Item.stock_delta))
            .join(Operation)
            .where(Operation.store_id == sid)
            .group_by(Item.product_id)
        ).all()
    )
    differences = []
    for i in db.scalars(select(Inventory).where(Inventory.store_id == sid)):
        expected = ledger.pop(i.product_id, 0)
        if expected != i.qty:
            differences.append(dict(product_id=i.product_id, qty=i.qty, ledger=expected))
    differences.extend(dict(product_id=pid, qty=0, ledger=q) for pid, q in ledger.items() if q)
    return {
        "ok": recorded == store.balance and not differences,
        "balance": store.balance,
        "ledger": recorded,
        "differences": differences,
    }


def rule_report(db: Session, sid: int, page: int) -> dict:
    lookup(db, Store, sid)
    rules = db.scalars(select(Rule).where(Rule.store_id == sid).order_by(Rule.id))
    events = db.scalars(
        select(AutomationEvent)
        .where(AutomationEvent.store_id == sid)
        .order_by(AutomationEvent.id.desc())
        .offset((page - 1) * 25)
        .limit(25)
    )
    return {
        "rules": [fields(r, "id", "product_id", "threshold", "batch", "active") for r in rules],
        "events": [
            fields(
                e,
                "id",
                "rule_id",
                "product_id",
                "day",
                "before",
                "after",
                "cost",
                "reason",
                "operation_id",
            )
            for e in events
        ],
    }


def demand_report(db: Session, sid: int, pid: int | None, page: int) -> dict:
    lookup(db, Store, sid)
    q = select(AdaptationEvent).where(AdaptationEvent.store_id == sid)
    if pid:
        q = q.where(AdaptationEvent.product_id == pid)
    events = db.scalars(q.order_by(AdaptationEvent.id.desc()).offset((page - 1) * 50).limit(50))
    return {
        "events": [
            fields(e, "id", "day", "product_id", "previous", "current", "evidence", "kind")
            for e in events
        ]
    }
