import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Wallet,
  ShoppingBag,
  TrendingUp,
  Users,
  MapPin,
  ShoppingBasket,
  Truck,
  Clock,
  Package,
  Store,
  Flag,
  Search,
  ChevronRight,
  UserRound,
  CalendarCheck,
  ReceiptText,
  Wheat,Milk,GlassWater,Candy,ShoppingCart,SprayCan,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import {
  useGame,
  useReport,
  rub,
  kinds,
  sources,
  stages,
  Pager,
  State,
} from './game'
import type { Analytics, OperationPage, OperationView } from './types'
import { Scene } from './Scene'
import { LedgerTable } from './LedgerTable'

function ProductIcon({kind}:{kind:string}) {
  const icons:Record<string,LucideIcon>={wheat:Wheat,milk:Milk,cup:GlassWater,candy:Candy,basket:ShoppingCart,spray:SprayCan}
  const Icon=icons[kind] || Package
  return <span className="product-icon"><Icon size={17}/></span>
}

export function Metric({
  label,
  value,
  Icon,
  tone = 'mint',
}: {
  label: string
  value: string | number
  Icon: LucideIcon
  tone?: string
}) {
  return (
    <article className="metric">
      <div className={'icon ' + tone}>
        <Icon size={18} />
      </div>
      <div>
        <small>{label}</small>
        <strong>{value}</strong>
      </div>
    </article>
  )
}
function Entries({rows}:{rows:OperationView[]}) {
  const [open, setOpen] = useState<number>()
  if (!rows.length)
    return <p className="empty">По выбранным условиям операций пока нет.</p>
  return (
    <div className="entries">
      {rows.map((o) => (
        <div className="entry-wrap" key={o.id}>
          <button
            className="entry"
            onClick={() => setOpen(open === o.id ? undefined : o.id)}
          >
            <span className={'icon ' + (o.delta > 0 ? 'mint' : 'peach')}>
              {o.delta > 0 ? <Wallet size={17} /> : <Truck size={17} />}
            </span>
            <span className="entry-name">
              <b>{kinds[o.kind]}</b>
              <small>День {o.day} · {sources[o.source]}</small>
            </span>
            <strong className={o.delta > 0 ? 'positive' : ''}>
              {o.delta > 0 ? '+' : ''}
              {rub(o.delta)}
            </strong>
            <ChevronRight size={15} />
          </button>
          {open === o.id && (
            <div className="entry-details">
              <p>
                Операция №{o.id} · {o.note} · Сумма {rub(o.amount)}
                {o.related_id ? ' · Связанная операция №' + o.related_id : ''}
              </p>
              {o.items.map((i) => (
                <p key={i.product_id}>
                  {i.name} · склад {i.stock_delta > 0 ? '+' : ''}
                  {i.stock_delta} шт. · цена {rub(i.price)} · себестоимость{' '}
                  {rub(i.cost)} · всего {rub(i.total)}
                </p>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
export function Home() {
  const { g, act, busy } = useGame(),
    s = g.store,
    path = '/stores/' + s.id
  const a = useReport<Analytics>('/analytics?store_id=' + s.id),
    ops = useReport<OperationPage>(path + '/operations?size=4')
  const m = a.data?.metrics,
    qty = g.inventory.reduce((v, i) => v + i.qty, 0),
    low = g.inventory.filter((i) => i.available && i.qty < 3)
  const c = g.customer,
    missing = c?.items.some(
      (i) => g.inventory.find((p) => p.id === i.product_id)!.qty < i.requested,
    )
  return (
    <>
      <section className="metrics">
        <Metric label="Баланс точки" value={rub(s.balance)} Icon={Wallet} />
        <Metric
          label="Выручка"
          value={m ? rub(m.revenue) : '…'}
          Icon={ShoppingBag}
          tone="sky"
        />
        <Metric
          label="Валовая прибыль"
          value={m ? rub(m.gross) : '…'}
          Icon={TrendingUp}
          tone="peach"
        />
        <Metric
          label="Покупатели"
          value={m?.customers ?? '…'}
          Icon={Users}
          tone="violet"
        />
      </section>
      {a.error && <State error={a.error} />}
      <div className="dashboard">
        <article className="panel scene-card">
          <div className="panel-title">
            <h2>
              <Store />
              Торговая точка
            </h2>
            <span className="tag green">Открыто</span>
          </div>
          <div className="scene">
            <span className="map-label">
              <MapPin size={13} /> Квартал у сквера
            </span>
            <Scene
              key={String(c?.id)+'/'+String(ops.data?.items[0]?.id)}
              delivery={ops.data?.items[0]?.kind==='PURCHASE'}
              level={s.level}
              network={g.stage === 3}
              customer={!!c}
              stock={qty}
            />
            {ops.data?.items[0] && ['PURCHASE','SALE','UPGRADE','STORE_OPENING'].includes(ops.data.items[0].kind) && <span className="scene-event">
              {ops.data.items[0].source==='AUTOMATION'?'Автопоставка':kinds[ops.data.items[0].kind]} · день {ops.data.items[0].day}
            </span>}
          </div>
          <div className="scene-footer">
            <div>
              <small>ЭТАП {g.stage} ИЗ 3</small>
              <h3>{s.name}</h3>
            </div>
            <span>
              <Package size={16} />
              {qty} / {s.capacity} шт.
            </span>
          </div>
        </article>
        <article className="panel cashier">
          <div className="panel-title">
            <h2>
              <ShoppingBasket />
              Касса
            </h2>
            <span className="tag">{c ? '1 в очереди' : 'Свободна'}</span>
          </div>
          <div className="cash-body">
            {c ? (
              <>
                <div className="buyer">
                  <span className="avatar">
                    <UserRound />
                  </span>
                  <div>
                    <h3>{c.name}</h3>
                    <small>Покупатель у кассы</small>
                  </div>
                </div>
                <div className="basket">
                  {c.items.map((i) => (
                    <div key={i.product_id}>
                      <span>{i.name}</span>
                      <b>× {i.requested}</b>
                    </div>
                  ))}
                  <div className="basket-total">
                    <span>Сумма корзины</span>
                    <b>
                      {rub(
                        c.items.reduce(
                          (sum, i) =>
                            sum +
                            i.requested *
                              g.inventory.find((p) => p.id === i.product_id)!
                                .price,
                          0,
                        ),
                      )}
                    </b>
                  </div>
                </div>
                <p className={missing ? 'warning' : 'positive'}>
                  {missing
                    ? 'Для заказа нужна поставка'
                    : 'Все товары есть на складе'}
                </p>
                {missing ? (
                  <Link
                    className="button primary wide"
                    to={
                      '/purchases?product=' +
                      c.items.find(
                        (i) =>
                          g.inventory.find((p) => p.id === i.product_id)!.qty <
                          i.requested,
                      )?.product_id
                    }
                  >
                    <Truck size={16} />
                    Закупить товар
                  </Link>
                ) : (
                  <button
                    className="primary wide"
                    disabled={busy}
                    onClick={() => act(path + '/customers/' + c.id + '/serve')}
                  >
                    Обслужить покупателя
                  </button>
                )}
              </>
            ) : (
              <p className="empty">Касса свободна. Пригласите покупателя.</p>
            )}
            <button
              className="wide"
              onClick={() => act(path + '/customers/generate')}
            >
              Следующий покупатель
            </button>
          </div>
        </article>
      </div>
      <div className="dashboard lower">
        <article className="panel">
          <div className="panel-title">
            <h2>
              <Clock />
              Последние операции
            </h2>
            <Link to="/operations">Все операции</Link>
          </div>
          {ops.data ? (
            <Entries rows={ops.data.items} />
          ) : (
            <State error={ops.error} />
          )}
        </article>
        <article className="panel">
          <div className="panel-title">
            <h2>
              <Flag />
              Развитие бизнеса
            </h2>
          </div>
          <div className="pad">
            <small>{stages[g.stage]} · Следующая цель</small>
            <h3>{s.level === 1 ? 'Открыть магазин' : 'Открыть новую точку'}</h3>
            <progress
              value={Math.min(g.day, g.development.min_day)}
              max={g.development.min_day}
            />
            <p>
              Игровой день {g.day} · Нужно {g.development.min_day}
            </p>
            <Link to="/growth">Условия развития</Link>
          </div>
        </article>
      </div>
      <div className="panel inline">
        <span>
          <Package size={16} /> Низкий остаток · {low.length} товаров
        </span>
        <Link to="/inventory">На склад</Link>
        <button onClick={() => act('/game/next-day')}>
          <CalendarCheck size={16} /> Завершить день
        </button>
      </div>
    </>
  )
}
export function Purchase() {
  const { g, act } = useGame(),
    [params] = useSearchParams(),
    available = g.inventory.filter((p) => p.available)
  const [pid, setPid] = useState(
      Number(params.get('product')) || available[0].id,
    ),
    [qty, setQty] = useState('10')
  const p = available.find((i) => i.id === pid) || available[0],
    n = Number(qty),
    used = g.inventory.reduce((a, i) => a + i.qty, 0)
  const invalid =
    n * p.cost > g.store.balance
      ? 'Недостаточно денег'
      : n + used > g.store.capacity
        ? 'Не хватает места на складе'
        : ''
  return (
    <div className="two">
      <article className="panel">
        <div className="panel-title">
          <h2>
            <Truck />
            Новая поставка
          </h2>
        </div>
        <form
          className="pad"
          onSubmit={(e) => {
            e.preventDefault()
            void act('/stores/' + g.store.id + '/purchases', {
              items: [{ product_id: p.id, qty: n }],
            })
          }}
        >
          <label>
            Товар
            <select value={p.id} onChange={(e) => setPid(+e.target.value)}>
              {available.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Количество, шт.
            <input
              type="number"
              min="1"
              max="10000"
              required
              value={qty}
              onChange={(e) => setQty(e.target.value)}
            />
          </label>
          <dl>
            <div>
              <dt>Цена поставщика</dt>
              <dd>{rub(p.cost)}</dd>
            </div>
            <div>
              <dt>Стоимость поставки</dt>
              <dd>{rub(n * p.cost)}</dd>
            </div>
          </dl>
          {invalid && <p className="warning">{invalid}</p>}
          <button disabled={!!invalid} className="primary wide">
            Подтвердить закупку
          </button>
        </form>
      </article>
      <article className="panel fit">
        <div className="panel-title">
          <h2>
            <Package />
            Приёмка
          </h2>
        </div>
        <div className="pad">
          <dl>
            <div>
              <dt>Доступный баланс</dt>
              <dd>{rub(g.store.balance)}</dd>
            </div>
            <div>
              <dt>Свободно на складе</dt>
              <dd>{g.store.capacity - used} шт.</dd>
            </div>
            <div>
              <dt>Остаток товара</dt>
              <dd>{p.qty} шт.</dd>
            </div>
          </dl>
        </div>
      </article>
    </div>
  )
}
export function Inventory() {
  const { g, act } = useGame(),
    [q, search] = useState(''),
    [category, cat] = useState(''),
    [status, filter] = useState(''),
    [sort, order] = useState('id'),
    [page, setPage] = useState(1)
  const [edit, setEdit] = useState(0),
    [price, setPrice] = useState('')
  const rows = g.inventory
    .filter(
      (p) =>
        p.name.toLowerCase().includes(q.toLowerCase()) &&
        (!category || category === p.category) &&
        (!status ||
          (status === 'open'
            ? p.available
            : status === 'low'
              ? p.available && p.qty < 3
              : !p.available)),
    )
    .sort((a, b) =>
      sort === 'qty'
        ? a.qty - b.qty
        : sort === 'price'
          ? a.price - b.price
          : sort === 'name'
            ? a.name.localeCompare(b.name, 'ru')
            : a.id - b.id,
    )
  return (
    <article className="panel">
      <div className="panel-title">
        <h2>
          <Package />
          Ассортимент
        </h2>
        <span className="tag">{rows.length} товаров</span>
      </div>
      <div className="filters">
        <label className="search">
          <Search size={16} />
          <input
            placeholder="Поиск товара"
            aria-label="Поиск товара"
            value={q}
            onChange={(e) => {
              search(e.target.value)
              setPage(1)
            }}
          />
        </label>
        <select
          aria-label="Категория"
          value={category}
          onChange={(e) => {
            cat(e.target.value)
            setPage(1)
          }}
        >
          <option value="">Все категории</option>
          {[...new Set(g.inventory.map((i) => i.category))].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <select
          aria-label="Статус"
          value={status}
          onChange={(e) => {
            filter(e.target.value)
            setPage(1)
          }}
        >
          <option value="">Все статусы</option>
          <option value="open">Доступные</option>
          <option value="low">Низкий остаток</option>
          <option value="closed">Закрытые</option>
        </select>
        <select
          aria-label="Сортировка товаров"
          value={sort}
          onChange={(e) => order(e.target.value)}
        >
          <option value="id">По каталогу</option>
          <option value="name">По названию</option>
          <option value="qty">По остатку</option>
          <option value="price">По цене</option>
        </select>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {[
                'Товар',
                'Закупка',
                'Розница',
                'Остаток',
                'Стоимость',
                'Вес спроса',
                'Статус',
                '',
              ].map((t, i) => (
                <th key={i}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice((page - 1) * 8, page * 8).map((p) => (
              <tr key={p.id}>
                <td>
                  <div className="product-name"><ProductIcon kind={p.icon}/><div><b>{p.name}</b><small>{p.category}</small></div></div>
                </td>
                <td>{rub(p.cost)}</td>
                <td>
                  {edit === p.id ? (
                    <form
                      className="row-form"
                      onSubmit={async (e) => {
                        e.preventDefault()
                        if (
                          await act(
                            '/stores/' +
                              g.store.id +
                              '/inventory/' +
                              p.id +
                              '/price',
                            { price: Math.round(Number(price) * 100) },
                            'PATCH',
                          )
                        )
                          setEdit(0)
                      }}
                    >
                      <input
                        aria-label="Цена в рублях"
                        type="number"
                        required
                        step=".01"
                        min=".01"
                        value={price}
                        onChange={(e) => setPrice(e.target.value)}
                      />
                      <button>Сохранить</button>
                    </form>
                  ) : (
                    <button
                      className="text-btn"
                      disabled={!p.available}
                      onClick={() => {
                        setEdit(p.id)
                        setPrice(String(p.price / 100))
                      }}
                    >
                      {rub(p.price)}
                    </button>
                  )}
                </td>
                <td>{p.qty}</td>
                <td>{rub(p.value)}</td>
                <td>{(p.base * p.multiplier).toFixed(2)}</td>
                <td>
                  <span className={'tag ' + (p.available ? 'green' : '')}>
                    {p.available
                      ? p.qty
                        ? 'В наличии'
                        : 'Пусто'
                      : 'С этапа 2'}
                  </span>
                </td>
                <td>
                  {p.available && (
                    <Link to={'/purchases?product=' + p.id}>Закупить</Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p className="empty">Товары не найдены.</p>}
      <Pager page={page} set={setPage} size={8} total={rows.length} />
    </article>
  )
}
export function History() {
  const { g } = useGame(),
    [filters, set] = useState<Record<string, string>>({}),
    [page, setPage] = useState(1)
  const change = (k: string, v: string) => {
    setPage(1)
    set({ ...filters, [k]: v })
  }
  const params = new URLSearchParams({ page: String(page), size: '15' })
  for (const [k, v] of Object.entries(filters))
    if (v)
      params.set(
        k,
        ['minimum', 'maximum'].includes(k)
          ? String(Math.round(Number(v) * 100))
          : v,
      )
  const r = useReport<OperationPage>(
    '/stores/' + g.store.id + '/operations?' + params,
  )
  return (
    <article className="panel">
      <div className="panel-title">
        <h2>
          <ReceiptText />
          Журнал операций
        </h2>
        <span className="tag">{r.data?.total ?? '…'} записей</span>
      </div>
      <div className="filters">
        <input
          placeholder="Поиск товара или операции"
          aria-label="Поиск операции"
          onChange={(e) => change('search', e.target.value)}
        />
        {Object.entries({ kind: kinds, source: sources }).map(
          ([k, options]) => (
            <select
              key={k}
              aria-label={k === 'kind' ? 'Тип' : 'Источник'}
              onChange={(e) => change(k, e.target.value)}
            >
              <option value="">
                {k === 'kind' ? 'Все типы' : 'Все источники'}
              </option>
              {Object.entries(options).map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </select>
          ),
        )}
        <select
          aria-label="Порядок операций"
          onChange={(e) => change('ascending', e.target.value)}
        >
          <option value="false">Сначала новые</option>
          <option value="true">Сначала старые</option>
        </select>
      </div>
      <details className="detail-filter">
        <summary>Период, товар и сумма</summary>
        <div className="filters">
          <select
            aria-label="Фильтр товара"
            onChange={(e) => change('product_id', e.target.value)}
          >
            <option value="">Все товары</option>
            {g.inventory.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          {[
            ['first', 'С дня'],
            ['last', 'По день'],
            ['minimum', 'От, ₽'],
            ['maximum', 'До, ₽'],
          ].map(([k, l]) => (
            <label key={k}>
              {l}
              <input
                type="number"
                min={k === 'first' || k === 'last' ? 1 : 0}
                onChange={(e) => change(k, e.target.value)}
              />
            </label>
          ))}
        </div>
      </details>
      {r.data ? (
        <>
          <LedgerTable rows={r.data.items} />
          <Pager total={r.data.total} size={15} page={page} set={setPage} />
        </>
      ) : (
        <State error={r.error} />
      )}
    </article>
  )
}
