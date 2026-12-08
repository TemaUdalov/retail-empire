export interface StoreView {
  id: number
  name: string
  balance: number
  capacity: number
  level: number
}

export interface StockView {
  id: number
  name: string
  category: string
  cost: number
  base: number
  level: number
  icon: string
  qty: number
  price: number
  multiplier: number
  observations: number
  updated_day: number
  available: boolean
  value: number
}

export interface Wanted {
  product_id: number
  requested: number
  name: string
}

export interface Buyer {
  id: number
  name: string
  items: Wanted[]
}

export interface Development {
  cost: number
  funding: number
  min_day: number
  ready: boolean
}

export interface Snapshot {
  day: number
  stage: number
  store: StoreView
  stores: StoreView[]
  inventory: StockView[]
  customer: Buyer | null
  development: Development
}

export interface ItemView {
  product_id: number
  qty: number
  price: number
  cost: number
  stock_delta: number
  total: number
  name: string
}

export interface OperationView {
  id: number
  store_id: number
  day: number
  kind: string
  source: string
  delta: number
  amount: number
  note: string
  related_id: number | null
  created: string
  items: ItemView[]
}

export interface OperationPage {
  total: number
  page: number
  items: OperationView[]
}

export interface Daily {
  day: number
  revenue: number
  expenses: number
  gross: number
  balance: number
}

export interface Top {
  name: string
  qty: number
}

export interface Analytics {
  metrics: Record<string, number>
  daily: Daily[]
  popular: Top[]
}

export interface Difference {
  product_id: number
  qty: number
  ledger: number
}

export interface Reconciliation {
  ok: boolean
  balance: number
  ledger: number
  differences: Difference[]
}

export interface RuleView {
  id: number
  product_id: number
  threshold: number
  batch: number
  active: boolean
}

export interface Trigger {
  id: number
  rule_id: number | null
  product_id: number
  day: number
  before: number
  after: number
  cost: number
  reason: string
  operation_id: number | null
}

export interface RuleReport {
  rules: RuleView[]
  events: Trigger[]
}

export interface Evidence {
  start: number
  end: number
  samples: number
  observations: number
  asked: number
  sold: number
  unmet: number
  total_units: number
  expected: number
  boundary: number
  reason: string
}

export interface Change {
  id: number
  day: number
  product_id: number
  previous: number
  current: number
  evidence: Evidence
  kind: string
}

export interface DemandReport {
  events: Change[]
}
