from datetime import datetime

from sqlalchemy import (
    JSON,
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


def pk():
    return mapped_column(primary_key=True)


def ref(target: str):
    return mapped_column(ForeignKey(target, ondelete="CASCADE"), index=True)


def timestamp():
    return mapped_column(DateTime(timezone=True), server_default=func.now())


class Game(Base):
    __tablename__ = "game"
    id: Mapped[int] = pk()
    day: Mapped[int] = mapped_column(default=1)
    stage: Mapped[int] = mapped_column(default=1)
    created: Mapped[datetime] = timestamp()
    updated: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    __table_args__ = (CheckConstraint("id = 1 AND day > 0 AND stage BETWEEN 1 AND 3"),)


class Store(Base):
    __tablename__ = "store"
    id: Mapped[int] = pk()
    game_id: Mapped[int] = ref("game.id")
    name: Mapped[str] = mapped_column(String(60))
    level: Mapped[int]
    balance: Mapped[int] = mapped_column(BigInteger, default=0)
    capacity: Mapped[int]
    __table_args__ = (CheckConstraint("balance >= 0 AND capacity > 0 AND level IN (1,2)"),)


class Product(Base):
    __tablename__ = "product"
    id: Mapped[int] = pk()
    name: Mapped[str] = mapped_column(unique=True)
    category: Mapped[str]
    cost: Mapped[int]
    recommended: Mapped[int]
    base: Mapped[float]
    level: Mapped[int]
    icon: Mapped[str]
    __table_args__ = (CheckConstraint("cost > 0 AND recommended > 0 AND base > 0"),)


class Inventory(Base):
    __tablename__ = "inventory"
    store_id: Mapped[int] = mapped_column(
        ForeignKey("store.id", ondelete="CASCADE"), primary_key=True
    )
    product_id: Mapped[int] = mapped_column(ForeignKey("product.id"), primary_key=True)
    qty: Mapped[int] = mapped_column(default=0)
    price: Mapped[int]
    multiplier: Mapped[float] = mapped_column(default=1.0)
    observations: Mapped[int] = mapped_column(default=0)
    reset_after: Mapped[int] = mapped_column(default=0)
    updated_day: Mapped[int] = mapped_column(default=0)
    __table_args__ = (CheckConstraint("qty >= 0 AND price > 0 AND multiplier BETWEEN 0.5 AND 2"),)


class Operation(Base):
    __tablename__ = "operation"
    id: Mapped[int] = pk()
    store_id: Mapped[int] = ref("store.id")
    day: Mapped[int]
    kind: Mapped[str]
    source: Mapped[str]
    delta: Mapped[int] = mapped_column(BigInteger)
    amount: Mapped[int] = mapped_column(BigInteger)
    note: Mapped[str]
    related_id: Mapped[int | None] = mapped_column(ForeignKey("operation.id", ondelete="SET NULL"))
    created: Mapped[datetime] = timestamp()
    __table_args__ = (
        Index("ix_operation_store_day", "store_id", "day", "id"),
        CheckConstraint("amount = abs(delta)"),
    )


class Item(Base):
    __tablename__ = "item"
    id: Mapped[int] = pk()
    operation_id: Mapped[int] = ref("operation.id")
    product_id: Mapped[int] = mapped_column(ForeignKey("product.id"), index=True)
    qty: Mapped[int]
    price: Mapped[int]
    cost: Mapped[int]
    stock_delta: Mapped[int]
    total: Mapped[int] = mapped_column(BigInteger)
    __table_args__ = (
        CheckConstraint(
            "qty > 0 AND price > 0 AND cost > 0 AND abs(stock_delta)=qty AND total=qty::bigint*price"
        ),
    )


class Customer(Base):
    __tablename__ = "customer"
    id: Mapped[int] = pk()
    store_id: Mapped[int] = ref("store.id")
    day: Mapped[int]
    name: Mapped[str]
    status: Mapped[str]
    operation_id: Mapped[int | None] = mapped_column(
        ForeignKey("operation.id", ondelete="SET NULL")
    )
    __table_args__ = (Index("ix_customer_store_status", "store_id", "status"),)


class RequestLine(Base):
    __tablename__ = "request_line"
    id: Mapped[int] = pk()
    customer_id: Mapped[int] = ref("customer.id")
    product_id: Mapped[int] = mapped_column(ForeignKey("product.id"))
    requested: Mapped[int]
    sold: Mapped[int] = mapped_column(default=0)
    reason: Mapped[str] = mapped_column(default="")
    __table_args__ = (CheckConstraint("requested > 0 AND sold BETWEEN 0 AND requested"),)


class Rule(Base):
    __tablename__ = "rule"
    id: Mapped[int] = pk()
    store_id: Mapped[int] = ref("store.id")
    product_id: Mapped[int] = mapped_column(ForeignKey("product.id"))
    threshold: Mapped[int]
    batch: Mapped[int]
    active: Mapped[bool]
    created: Mapped[datetime] = timestamp()
    updated: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    __table_args__ = (
        UniqueConstraint("store_id", "product_id"),
        CheckConstraint("threshold > 0 AND batch > 0"),
    )


class AutomationEvent(Base):
    __tablename__ = "automation_event"
    id: Mapped[int] = pk()
    store_id: Mapped[int] = ref("store.id")
    rule_id: Mapped[int | None] = mapped_column(ForeignKey("rule.id", ondelete="SET NULL"))
    product_id: Mapped[int] = mapped_column(ForeignKey("product.id"))
    day: Mapped[int]
    before: Mapped[int]
    after: Mapped[int]
    cost: Mapped[int]
    reason: Mapped[str]
    operation_id: Mapped[int | None] = mapped_column(
        ForeignKey("operation.id", ondelete="SET NULL")
    )


class AdaptationEvent(Base):
    __tablename__ = "adaptation_event"
    id: Mapped[int] = pk()
    store_id: Mapped[int] = ref("store.id")
    product_id: Mapped[int] = mapped_column(ForeignKey("product.id"))
    day: Mapped[int]
    kind: Mapped[str]
    previous: Mapped[float]
    current: Mapped[float]
    evidence: Mapped[dict] = mapped_column(JSON)


class Receipt(Base):
    __tablename__ = "receipt"
    key: Mapped[str] = mapped_column(String(36), primary_key=True)
    fingerprint: Mapped[str]
    response: Mapped[dict] = mapped_column(JSON)
