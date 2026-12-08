import random

from sqlalchemy import func, select
from .economy import next_multiplier, require
from .models import AdaptationEvent, Customer, RequestLine, Store
from .trading import Counter

NAMES = ["Анна", "Михаил", "Ольга", "Лев", "Дарья", "Иван", "Вера", "Марк"]


def waiting(counter: Counter) -> Customer | None:
    return counter.db.scalar(
        select(Customer).where(Customer.store_id == counter.store.id, Customer.status == "waiting")
    )


def generate(counter: Counter, rng: random.Random) -> tuple[Customer, list[RequestLine]]:
    goods = counter.available
    # Independent preferences retain an exploration channel even after strong adaptation.
    explore = rng.random() < 0.35
    weights = [
        p.base
        * (1 if explore else counter.stock[p.id].multiplier)
        * (1.45 if (counter.game.day + p.id // 3) % 5 == 0 else 1)
        for p in goods
    ]
    picks: dict[int, int] = {}
    for p in rng.choices(goods, weights, k=rng.choice([1, 1, 2, 2, 3])):
        picks[p.id] = picks.get(p.id, 0) + rng.randint(1, 2)
    c = Customer(
        store_id=counter.store.id, day=counter.game.day, name=rng.choice(NAMES), status="waiting"
    )
    counter.db.add(c)
    counter.db.flush()
    lines = [
        RequestLine(customer_id=c.id, product_id=pid, requested=q, sold=0)
        for pid, q in picks.items()
    ]
    counter.db.add_all(lines)
    return c, lines


def customer_lines(counter: Counter, customer: Customer) -> list[RequestLine]:
    return list(
        counter.db.scalars(select(RequestLine).where(RequestLine.customer_id == customer.id))
    )


def close_customer(
    counter: Counter,
    customer: Customer,
    lines: list[RequestLine],
    *,
    partial: bool,
    skipped: bool = False,
) -> int:
    require(customer.store_id == counter.store.id, "Покупатель другой точки", 404)
    require(customer.status == "waiting", "Покупатель уже покинул кассу")
    basket = {}
    for line in lines:
        qty = 0 if skipped else line.requested
        if partial:
            qty = min(qty, counter.stock[line.product_id].qty)
        if qty:
            basket[line.product_id] = qty
    op = (
        counter.trade(basket, buy=False, source="SIMULATION" if partial else "MANUAL")
        if basket
        else None
    )
    customer.status = "served" if op else "missed"
    customer.operation_id = op.id if op else None
    for line in lines:
        line.sold = basket.get(line.product_id, 0)
        line.reason = (
            "Покупатель ушёл"
            if skipped
            else ("Не хватило товара" if line.sold < line.requested else "")
        )
    return op.amount if op else 0


def adaptation(counter: Counter, reset: bool = False) -> int:
    """Aggregate completed requests in a seven-day window above the reset watermark."""
    db = counter.db
    day = counter.game.day
    available = counter.available
    start = max(1, day - 6)
    boundary = max(i.reset_after for i in counter.stock.values())
    rows = db.execute(
        select(
            RequestLine.product_id,
            func.count(),
            func.sum(RequestLine.requested),
            func.sum(RequestLine.sold),
        )
        .join(Customer)
        .where(
            Customer.store_id == counter.store.id,
            Customer.status != "waiting",
            Customer.day.between(start, day),
            RequestLine.id > boundary,
        )
        .group_by(RequestLine.product_id)
    ).all()
    stats = {pid: (n, asked, sold) for pid, n, asked, sold in rows}
    samples = sum(r[0] for r in stats.values())
    units = sum(r[1] for r in stats.values())
    bases = sum(p.base for p in available)
    if reset:
        boundary = db.scalar(select(func.max(RequestLine.id))) or 0
        for inv in counter.stock.values():
            inv.reset_after = boundary
    changes = 0
    for p in available:
        inv = counter.stock[p.id]
        n, asked, sold = stats.get(p.id, (0, 0, 0))
        previous = inv.multiplier
        value = 1.0 if reset else next_multiplier(previous, asked, units, p.base / bases, samples)
        inv.multiplier, inv.observations, inv.updated_day = value, 0 if reset else n, day
        evidence = {
            "start": start,
            "end": day,
            "samples": samples,
            "observations": n,
            "asked": asked,
            "sold": sold,
            "unmet": asked - sold,
            "total_units": units,
            "expected": round(p.base / bases, 5),
            "boundary": boundary,
            "reason": "Ручной сброс"
            if reset
            else ("Меньше 12 наблюдений" if samples < 12 else "Доля запрошенных единиц за период"),
        }
        db.add(
            AdaptationEvent(
                store_id=counter.store.id,
                product_id=p.id,
                day=day,
                kind="reset" if reset else "update",
                previous=previous,
                current=value,
                evidence=evidence,
            )
        )
        changes += int(previous != value)
    return changes


def simulate(
    db, game, days: int, seed: int | None, *, generate_traffic: bool = True
) -> dict[str, int]:
    """A bounded batch commits as a whole; every counter shares the same game calendar."""
    rng = random.Random(seed)
    counters = [Counter(db, game, sid) for sid in db.scalars(select(Store.id).order_by(Store.id))]
    result = dict(
        days=days, customers=0, sales=0, unmet=0, revenue=0, expenses=0, automations=0, changes=0
    )
    for _ in range(days):
        for counter in counters:
            current = waiting(counter)
            visitors = (
                (rng.randint(8, 12) if counter.store.level == 1 else rng.randint(15, 22))
                if generate_traffic
                else 0
            )
            for index in range(max(visitors, int(current is not None))):
                if current is not None and index == 0:
                    customer, lines = current, customer_lines(counter, current)
                else:
                    customer, lines = generate(counter, rng)
                amount = close_customer(counter, customer, lines, partial=True)
                result["customers"] += 1
                result["sales"] += int(amount > 0)
                result["revenue"] += amount
                result["unmet"] += sum(line.sold < line.requested for line in lines)
            counter.check_rules()
            result["changes"] += adaptation(counter)
        game.day += 1
    result["automations"] = sum(c.auto_count for c in counters)
    result["expenses"] = sum(c.auto_cost for c in counters)
    return result
