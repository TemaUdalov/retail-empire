from pydantic import BaseModel


class StoreView(BaseModel):
    id: int
    name: str
    balance: int
    capacity: int
    level: int


class StockView(BaseModel):
    id: int
    name: str
    category: str
    cost: int
    base: float
    level: int
    icon: str
    qty: int
    price: int
    multiplier: float
    observations: int
    updated_day: int
    available: bool
    value: int


class Wanted(BaseModel):
    product_id: int
    requested: int
    name: str


class Buyer(BaseModel):
    id: int
    name: str
    items: list[Wanted]


class Development(BaseModel):
    cost: int
    funding: int
    min_day: int
    ready: bool


class Snapshot(BaseModel):
    day: int
    stage: int
    store: StoreView
    stores: list[StoreView]
    inventory: list[StockView]
    customer: Buyer | None
    development: Development


class ItemView(BaseModel):
    product_id: int
    qty: int
    price: int
    cost: int
    stock_delta: int
    total: int
    name: str


class OperationView(BaseModel):
    id: int
    store_id: int
    day: int
    kind: str
    source: str
    delta: int
    amount: int
    note: str
    related_id: int | None
    created: str
    items: list[ItemView]


class OperationPage(BaseModel):
    total: int
    page: int
    items: list[OperationView]


class Daily(BaseModel):
    day: int
    revenue: int
    expenses: int
    gross: int
    balance: int


class Top(BaseModel):
    name: str
    qty: int


class Analytics(BaseModel):
    metrics: dict[str, int]
    daily: list[Daily]
    popular: list[Top]


class Difference(BaseModel):
    product_id: int
    qty: int
    ledger: int


class Reconciliation(BaseModel):
    ok: bool
    balance: int
    ledger: int
    differences: list[Difference]


class RuleView(BaseModel):
    id: int
    product_id: int
    threshold: int
    batch: int
    active: bool


class Trigger(BaseModel):
    id: int
    rule_id: int | None
    product_id: int
    day: int
    before: int
    after: int
    cost: int
    reason: str
    operation_id: int | None


class RuleReport(BaseModel):
    rules: list[RuleView]
    events: list[Trigger]


class Evidence(BaseModel):
    start: int
    end: int
    samples: int
    observations: int
    asked: int
    sold: int
    unmet: int
    total_units: int
    expected: float
    boundary: int
    reason: str


class Change(BaseModel):
    id: int
    day: int
    product_id: int
    previous: float
    current: float
    evidence: Evidence
    kind: str


class DemandReport(BaseModel):
    events: list[Change]
