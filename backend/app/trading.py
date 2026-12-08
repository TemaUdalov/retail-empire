from datetime import datetime, timezone
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .catalog import CATEGORIES, GOODS, ICONS
from .economy import BusinessError, development, line_total, needs_order, require
from .models import (
    AutomationEvent,
    Customer,
    Game,
    Inventory,
    Item,
    Operation,
    Product,
    RequestLine,
    Rule,
    Store,
)
from .schemas import RuleInput


def lookup(db: Session, model, key):
    entity = db.get(model, key)
    require(entity is not None, "Объект не найден", 404)
    return entity


def post(
    db: Session, store: Store, day: int, kind: str, delta: int, source: str, note: str
) -> Operation:
    require(store.balance + delta >= 0, "Недостаточно денег в кассе")
    store.balance += delta
    operation = Operation(
        store_id=store.id,
        day=day,
        kind=kind,
        amount=abs(delta),
        delta=delta,
        source=source,
        note=note,
    )
    db.add(operation)
    db.flush()
    return operation


def create_store(db: Session, name: str, level: int) -> Store:
    store = Store(game_id=1, name=name, level=level, capacity=120 if level == 1 else 500, balance=0)
    db.add(store)
    db.flush()
    for p in db.scalars(select(Product).order_by(Product.id)):
        db.add(Inventory(store_id=store.id, product_id=p.id, price=p.recommended))
    return store


def new_game(db: Session, game: Game) -> None:
    db.execute(delete(Store))
    game.day = game.stage = 1
    game.created = game.updated = datetime.now(timezone.utc)
    store = create_store(db, "Ларёк у сквера", 1)
    post(db, store, 1, "INITIAL_CAPITAL", 3_000_000, "SYSTEM", "Стартовый капитал")
    first = Customer(store_id=store.id, day=1, name="Анна", status="waiting")
    db.add(first)
    db.flush()
    db.add(RequestLine(customer_id=first.id, product_id=1, requested=1))


def bootstrap(db: Session) -> None:
    db.execute(insert(Game).values(id=1, day=1, stage=1).on_conflict_do_nothing())
    game = db.scalar(select(Game).with_for_update())
    if db.scalar(select(Store.id).limit(1)) is not None:
        return
    if db.get(Product, 1) is None:
        for i, (name, cat, buy, sell, base) in enumerate(GOODS, 1):
            db.add(
                Product(
                    id=i,
                    name=name,
                    category=CATEGORIES[cat],
                    cost=buy * 100,
                    recommended=sell * 100,
                    base=base,
                    level=1 if i <= 8 else 2,
                    icon=ICONS[cat],
                )
            )
    new_game(db, game)


class Counter:
    """One store in the locked transaction. Reuse its stock and rules during simulation."""

    def __init__(self, db: Session, game: Game, store_id: int):
        self.db, self.game = db, game
        self.store: Store = lookup(db, Store, store_id)
        rows = db.execute(
            select(Inventory, Product)
            .join(Product)
            .where(Inventory.store_id == store_id)
            .order_by(Product.id)
        ).all()
        self.stock = {p.id: i for i, p in rows}
        self.products = {p.id: p for i, p in rows}
        self.rules = list(
            db.scalars(select(Rule).where(Rule.store_id == store_id).order_by(Rule.id))
        )
        self.auto_count = self.auto_cost = 0

    @property
    def available(self) -> list[Product]:
        return [p for p in self.products.values() if p.level <= self.store.level]

    def validate_product(self, pid: int) -> Product:
        require(pid in self.products, "Товар не найден", 404)
        p = self.products[pid]
        require(p.level <= self.store.level, "Товар откроется на этапе магазина")
        return p

    def trade(self, basket: dict[int, int], *, buy: bool, source: str) -> Operation:
        require(
            bool(basket) and all(q > 0 for q in basket.values()),
            "Пустая корзина или неверное количество",
            422,
        )
        total = 0
        for pid, qty in basket.items():
            p = self.validate_product(pid)
            inv = self.stock[pid]
            require(buy or inv.qty >= qty, f"Недостаточно товара «{p.name}». Остаток: {inv.qty}")
            total += line_total(qty, p.cost if buy else inv.price)
        if buy:
            require(
                sum(i.qty for i in self.stock.values()) + sum(basket.values())
                <= self.store.capacity,
                "На складе недостаточно места",
            )
        op = post(
            self.db,
            self.store,
            self.game.day,
            "PURCHASE" if buy else "SALE",
            -total if buy else total,
            source,
            "Поставка товаров" if buy else "Продажа на кассе",
        )
        for pid, qty in basket.items():
            p, inv = self.products[pid], self.stock[pid]
            delta = qty if buy else -qty
            price = p.cost if buy else inv.price
            inv.qty += delta
            self.db.add(
                Item(
                    operation_id=op.id,
                    product_id=pid,
                    qty=qty,
                    price=price,
                    cost=p.cost,
                    stock_delta=delta,
                    total=line_total(qty, price),
                )
            )
        if not buy:
            self.check_rules()
        return op

    def check_rules(self) -> None:
        for rule in self.rules:
            if needs_order(rule.active, self.stock[rule.product_id].qty, rule.threshold):
                self.run_rule(rule)

    def run_rule(self, rule: Rule) -> str:
        inv = self.stock[rule.product_id]
        before, cost, operation_id = inv.qty, 0, None
        if not rule.active:
            reason = "Правило отключено"
        elif before >= rule.threshold:
            reason = f"Остаток {before} достиг порога {rule.threshold}"
        else:
            try:
                op = self.trade({rule.product_id: rule.batch}, buy=True, source="AUTOMATION")
                cost, operation_id = op.amount, op.id
                self.auto_count += 1
                self.auto_cost += cost
                reason = (
                    f"Остаток {before} ниже порога {rule.threshold}. Закуплено {rule.batch} шт."
                )
            except BusinessError as exc:
                reason = exc.message
        self.db.add(
            AutomationEvent(
                store_id=self.store.id,
                rule_id=rule.id,
                product_id=rule.product_id,
                day=self.game.day,
                before=before,
                after=inv.qty,
                cost=cost,
                reason=reason,
                operation_id=operation_id,
            )
        )
        return reason

    def save_rule(self, data: RuleInput, rule_id: int | None) -> Rule:
        self.validate_product(data.product_id)
        existing = next((r for r in self.rules if r.product_id == data.product_id), None)
        require(existing is None or existing.id == rule_id, "Для товара уже есть правило")
        if rule_id is None:
            require(
                len(self.rules) < (4 if self.store.level == 1 else 24),
                "Достигнут лимит правил этого этапа",
            )
            rule = Rule(store_id=self.store.id)
            self.db.add(rule)
        else:
            rule = lookup(self.db, Rule, rule_id)
            require(rule.store_id == self.store.id, "Правило другого магазина", 404)
        for key, value in data.model_dump().items():
            setattr(rule, key, value)
        self.db.flush()
        return rule

    def grow(self, name: str | None = None) -> Store:
        s = self.store
        plan = development(s.level, self.game.day, s.balance)
        require(plan["ready"], "Проверьте день и доступный баланс в условиях развития")
        require((name is None) == (s.level == 1), "Действие недоступно на текущем этапе")
        if name is None:
            post(
                self.db,
                s,
                self.game.day,
                "UPGRADE",
                -plan["cost"],
                "MANUAL",
                "Расширение до магазина",
            )
            s.level, s.capacity, s.name, self.game.stage = 2, 500, "Маркет у сквера", 2
            return s
        require(len(list(self.db.scalars(select(Store.id)))) < 6, "Достигнут предел в шесть точек")
        branch = create_store(self.db, name.strip(), 2)
        post(
            self.db,
            s,
            self.game.day,
            "STORE_OPENING",
            -plan["cost"],
            "MANUAL",
            f"Открытие: {branch.name}",
        )
        debit = post(
            self.db,
            s,
            self.game.day,
            "TRANSFER_OUT",
            -plan["funding"],
            "SYSTEM",
            f"Финансирование: {branch.name}",
        )
        credit = post(
            self.db,
            branch,
            self.game.day,
            "TRANSFER_IN",
            plan["funding"],
            "SYSTEM",
            f"Перевод из «{s.name}»",
        )
        debit.related_id, credit.related_id = credit.id, debit.id
        self.game.stage = 3
        return branch
