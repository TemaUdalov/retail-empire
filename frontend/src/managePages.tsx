import { useState } from 'react'
import {
  AreaChart,
  Area,
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
  BarChart,
  Bar,
} from 'recharts'
import {
  Wallet,
  TrendingUp,
  ShoppingBag,
  ReceiptText,
  Activity,
  Workflow,
  Flag,
  Store,
  Settings,
  BookOpen,
  ShieldCheck,
} from 'lucide-react'
import { Metric } from './tradePages'
import { Scene } from './Scene'
import { useGame, useReport, rub, stages, State, Pager } from './game'
import type {
  Analytics,
  Reconciliation,
  RuleReport,
  RuleView,
  DemandReport,
} from './types'

export function Analysis() {
  const { g, act } = useGame(),
    [network, scope] = useState(false),
    [first, from] = useState('1'),
    [last, to] = useState(''),
    [amount, setAmount] = useState('100')
  const r = useReport<Analytics>(
    '/analytics?first=' +
      (first || 1) +
      (last ? '&last=' + last : '') +
      (network ? '' : '&store_id=' + g.store.id),
  )
  const check = useReport<Reconciliation>(
    '/stores/' + g.store.id + '/reconciliation',
  )
  const m = r.data?.metrics
  return (
    <>
      <div className="panel filters">
        <select
          aria-label="Область аналитики"
          value={network ? 'network' : 'store'}
          onChange={(e) => scope(e.target.value === 'network')}
        >
          <option value="store">Выбранная точка</option>
          <option value="network">Вся сеть</option>
        </select>
        <label>
          С дня
          <input
            type="number"
            min="1"
            value={first}
            onChange={(e) => from(e.target.value)}
          />
        </label>
        <label>
          По день
          <input
            type="number"
            min="1"
            placeholder={String(g.day)}
            value={last}
            onChange={(e) => to(e.target.value)}
          />
        </label>
      </div>
      {!m || !r.data ? (
        <State error={r.error} />
      ) : (
        <>
          <section className="metrics">
            <Metric
              label="Текущий баланс"
              value={rub(m.balance)}
              Icon={Wallet}
            />
            <Metric
              label="Выручка за период"
              value={rub(m.revenue)}
              Icon={ShoppingBag}
              tone="sky"
            />
            <Metric
              label="Валовая прибыль"
              value={rub(m.gross)}
              Icon={TrendingUp}
              tone="peach"
            />
            <Metric
              label="Средний чек"
              value={rub(m.average)}
              Icon={ReceiptText}
              tone="violet"
            />
          </section>
          <article className="panel">
            <div className="panel-title">
              <h2>Финансы по игровым дням</h2>
              <span className="tag">Рубли</span>
            </div>
            <div className="chart">
              {r.data.daily.length ? (
                <ResponsiveContainer width="100%" height={260}>
                  <AreaChart
                    data={r.data.daily.map((d) => ({
                      ...d,
                      revenue: d.revenue / 100,
                      expenses: d.expenses / 100,
                      gross: d.gross / 100,
                      balance: d.balance / 100,
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 5" vertical={false} />
                    <XAxis dataKey="day" />
                    <YAxis width={62} />
                    <Tooltip />
                    <Legend />
                    <Area
                      dataKey="revenue"
                      name="Выручка"
                      stroke="#13715b"
                      fill="#c4e7d7"
                    />
                    <Area
                      dataKey="expenses"
                      name="Расходы"
                      stroke="#dc8c5c"
                      fillOpacity={0}
                    />
                    <Area
                      dataKey="gross"
                      name="Прибыль"
                      stroke="#687cb0"
                      fillOpacity={0}
                    />
                    <Area
                      dataKey="balance"
                      name="Баланс"
                      stroke="#7b9191"
                      fillOpacity={0}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <p className="empty">За период нет операций.</p>
              )}
            </div>
          </article>
          <div className="two">
            <article className="panel">
              <div className="panel-title">
                <h2>Финансовый отчёт</h2>
              </div>
              <dl className="pad">
                {Object.entries({
                  Закупки: rub(m.purchases),
                  Развитие: rub(m.development),
                  'Себестоимость продаж': rub(m.cost_sold),
                  'Остатки сейчас': rub(m.stock_value),
                  'Денежный поток бизнеса': rub(m.net_flow),
                  'Выведено за период': rub(m.withdrawn),
                  'Личные средства игрока': rub(m.personal),
                  'Число продаж': m.sales,
                  'Неудовлетворённый спрос, шт.': m.unmet,
                }).map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </article>
            <article className="panel fit">
              <div className="panel-title">
                <h2>Популярные товары</h2>
              </div>
              <dl className="pad">
                {r.data.popular.length ? (
                  r.data.popular.map((p) => (
                    <div key={p.name}>
                      <dt>{p.name}</dt>
                      <dd>{p.qty} шт.</dd>
                    </div>
                  ))
                ) : (
                  <p>Рейтинг появится после первой продажи.</p>
                )}
              </dl>
            </article>
          </div>
        </>
      )}
      <div className="two">
        <article className="panel">
          <div className="panel-title">
            <h2>
              <ShieldCheck />
              Сверка точки
            </h2>
          </div>
          <div className="pad">
            {check.data ? (
              <>
                <h3 className={check.data.ok ? 'positive' : 'warning'}>
                  {check.data.ok
                    ? 'Деньги и остатки совпадают'
                    : 'Обнаружено расхождение'}
                </h3>
                <p>
                  Касса {rub(check.data.balance)} · Журнал{' '}
                  {rub(check.data.ledger)}
                </p>
                {check.data.differences.map((d) => (
                  <p key={d.product_id}>
                    Товар №{d.product_id} · Склад {d.qty}, журнал {d.ledger}
                  </p>
                ))}
              </>
            ) : (
              <State error={check.error} />
            )}
          </div>
        </article>
        <article className="panel">
          <div className="panel-title">
            <h2>Вывод средств</h2>
          </div>
          <form
            className="pad"
            onSubmit={(e) => {
              e.preventDefault()
              void act('/stores/' + g.store.id + '/withdrawals', {
                amount: Math.round(Number(amount) * 100),
              })
            }}
          >
            <label>
              Сумма из кассы точки, ₽
              <input
                type="number"
                step=".01"
                min=".01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            <button>Вывести деньги</button>
          </form>
        </article>
      </div>
    </>
  )
}
export function Automation() {
  const { g, act } = useGame(),
    base = '/stores/' + g.store.id + '/automation',
    [page, setPage] = useState(1)
  const r = useReport<RuleReport>(base + '?page=' + page)
  const [id, edit] = useState<number>(),
    [product, pick] = useState(g.inventory[0].id),
    [threshold, limit] = useState('5'),
    [batch, order] = useState('15'),
    [active, toggle] = useState(true)
  const name = (pid: number) => g.inventory.find((p) => p.id === pid)?.name
  function load(rule: RuleView) {
    edit(rule.id)
    pick(rule.product_id)
    limit(String(rule.threshold))
    order(String(rule.batch))
    toggle(rule.active)
  }
  return (
    <>
      <div className="two">
        <article className="panel">
          <div className="panel-title">
            <h2>
              <Workflow />
              {id ? 'Редактирование правила' : 'Новое правило'}
            </h2>
          </div>
          <form
            className="pad"
            onSubmit={async (e) => {
              e.preventDefault()
              if (
                await act(
                  base + '/rules' + (id ? '/' + id : ''),
                  {
                    product_id: product,
                    threshold: +threshold,
                    batch: +batch,
                    active,
                  },
                  id ? 'PUT' : 'POST',
                )
              )
                edit(undefined)
            }}
          >
            <label>
              Товар
              <select value={product} onChange={(e) => pick(+e.target.value)}>
                {g.inventory
                  .filter((p) => p.available)
                  .map((p) => (
                    <option value={p.id} key={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>
            <div className="form-grid">
              <label>
                Остаток ниже
                <input
                  type="number"
                  required
                  min="1"
                  max="10000"
                  value={threshold}
                  onChange={(e) => limit(e.target.value)}
                />
              </label>
              <label>
                Закупить, шт.
                <input
                  type="number"
                  required
                  min="1"
                  max="10000"
                  value={batch}
                  onChange={(e) => order(e.target.value)}
                />
              </label>
            </div>
            <label className="check">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => toggle(e.target.checked)}
              />
              Правило активно
            </label>
            <button className="primary">
              {id ? 'Сохранить изменения' : 'Создать правило'}
            </button>
            {id && (
              <button type="button" onClick={() => edit(undefined)}>
                Отмена
              </button>
            )}
          </form>
        </article>
        <article className="panel fit">
          <div className="panel-title">
            <h2>Правила точки</h2>
          </div>
          {r.data ? (
            r.data.rules.length ? (
              r.data.rules.map((rule) => (
                <div className="pad block" key={rule.id}>
                  <b>{name(rule.product_id)}</b>
                  <p>
                    {rule.active ? 'Включено' : 'Отключено'} · При остатке ниже{' '}
                    {rule.threshold} заказать {rule.batch} шт.
                  </p>
                  <div className="chips">
                    <button
                      onClick={() =>
                        act('/automation/rules/' + rule.id + '/run')
                      }
                    >
                      Проверить
                    </button>
                    <button onClick={() => load(rule)}>Изменить</button>
                    <button
                      onClick={() =>
                        act(
                          base + '/rules/' + rule.id,
                          {
                            product_id: rule.product_id,
                            threshold: rule.threshold,
                            batch: rule.batch,
                            active: !rule.active,
                          },
                          'PUT',
                        )
                      }
                    >
                      {rule.active ? 'Отключить' : 'Включить'}
                    </button>
                    <button
                      className="danger-link"
                      onClick={() => {
                        if (confirm('Удалить это правило закупки?'))
                          void act(
                            '/automation/rules/' + rule.id,
                            undefined,
                            'DELETE',
                          )
                      }}
                    >
                      Удалить
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <p className="empty">
                Создайте первое правило для автоматической поставки.
              </p>
            )
          ) : (
            <State error={r.error} />
          )}
        </article>
      </div>
      <article className="panel">
        <div className="panel-title">
          <h2>История проверок</h2>
        </div>
        {r.data?.events.length ? (
          <>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {['День', 'Товар', 'Остаток', 'Расход', 'Результат'].map(
                      (k) => (
                        <th key={k}>{k}</th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {r.data.events.map((e) => (
                    <tr key={e.id}>
                      <td>{e.day}</td>
                      <td>{name(e.product_id)}</td>
                      <td>
                        {e.before} → {e.after}
                      </td>
                      <td>{rub(e.cost)}</td>
                      <td>
                        {e.reason}
                        {e.operation_id ? ' · №' + e.operation_id : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p className="empty">Записей за эту страницу нет.</p>
        )}
        <Pager
          page={page}
          set={setPage}
          total={page * 25 + (r.data?.events.length === 25 ? 1 : 0)}
        />
      </article>
    </>
  )
}
export function Demand() {
  const { g, act } = useGame(),
    [pid, pick] = useState(g.inventory[0].id),
    [page, setPage] = useState(1),
    goods = g.inventory.filter((p) => p.available),
    p = goods.find((x) => x.id === pid)!
  const r = useReport<DemandReport>(
    '/stores/' + g.store.id + '/adaptation?product_id=' + pid + '&page=' + page,
  )
  return (
    <>
      <div className="two">
        <article className="panel">
          <div className="panel-title">
            <h2>
              <Activity />
              Вес спроса
            </h2>
          </div>
          <div className="pad">
            <label>
              Товар
              <select
                value={pid}
                onChange={(e) => {
                  pick(+e.target.value)
                  setPage(1)
                }}
              >
                {goods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <dl>
              {Object.entries({
                'Базовый вес': p.base,
                'Текущий вес': (p.base * p.multiplier).toFixed(3),
                'Изменение веса': (p.base * (p.multiplier - 1)).toFixed(3),
                'Наблюдения в окне': p.observations,
              }).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </article>
        <article className="panel">
          <div className="panel-title">
            <h2>Как меняется спрос</h2>
          </div>
          <div className="pad">
            <p>
              В конце дня система сравнивает долю запрошенных единиц за семь
              дней с базовой долей товара. Учитываются и товары, которых не
              хватило.
            </p>
            <p>
              После 12 наблюдений коэффициент проходит 20% пути к целевому
              значению. Границы коэффициента — от 0,5 до 2. Для 35% корзин
              используются базовые предпочтения.
            </p>
            <button
              onClick={() => {
                if (
                  confirm(
                    'Вернуть базовые веса для всей точки? История операций сохранится.',
                  )
                )
                  void act('/stores/' + g.store.id + '/adaptation/reset', {
                    confirm: true,
                  })
              }}
            >
              Сбросить адаптацию
            </button>
          </div>
        </article>
      </div>
      <div className="two">
        <article className="panel">
          <div className="panel-title">
            <h2>Базовый и текущий вес</h2>
          </div>
          <div className="chart">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart
                data={[
                  {
                    name: p.name,
                    base: p.base,
                    current: p.base * p.multiplier,
                  },
                ]}
              >
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar
                  dataKey="base"
                  name="Базовый"
                  fill="#b5c9bf"
                  maxBarSize={56}
                />
                <Bar
                  dataKey="current"
                  name="Текущий"
                  fill="#29826a"
                  maxBarSize={56}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>
        <article className="panel">
          <div className="panel-title">
            <h2>Коэффициент по дням</h2>
          </div>
          <div className="chart">
            {r.data?.events.length ? (
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={[...r.data.events].reverse()}>
                  <CartesianGrid strokeDasharray="3 5" />
                  <XAxis dataKey="day" />
                  <YAxis domain={[0.5, 2]} />
                  <Tooltip />
                  <Line
                    dataKey="current"
                    name="Коэффициент"
                    stroke="#218465"
                    strokeWidth={2}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <p className="empty">
                Завершите день, чтобы получить первое наблюдение.
              </p>
            )}
          </div>
        </article>
      </div>
      <article className="panel">
        <div className="panel-title">
          <h2>История и основания изменений</h2>
        </div>
        {r.data ? (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[
                    'День',
                    'Коэффициент',
                    'Период',
                    'Данные по товару',
                    'Основание',
                  ].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.data.events.map((e) => (
                  <tr key={e.id}>
                    <td>{e.day}</td>
                    <td>
                      {e.previous} → {e.current}
                    </td>
                    <td>
                      {e.evidence.start}–{e.evidence.end}
                    </td>
                    <td>
                      Запрошено {e.evidence.asked} · Продано {e.evidence.sold} ·
                      Дефицит {e.evidence.unmet}
                    </td>
                    <td>
                      {e.evidence.reason}
                      <small>
                        Всего наблюдений {e.evidence.samples}, единиц{' '}
                        {e.evidence.total_units}. Базовая доля{' '}
                        {(100 * e.evidence.expected).toFixed(1)}%
                      </small>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!r.data.events.length && (
              <p className="empty">История пока пуста.</p>
            )}
          </div>
        ) : (
          <State error={r.error} />
        )}
        <Pager
          page={page}
          set={setPage}
          size={50}
          total={page * 50 + (r.data?.events.length === 50 ? 1 : 0)}
        />
      </article>
    </>
  )
}
export function Growth() {
  const { g, act, choose } = useGame(),
    [name, setName] = useState('Маркет на набережной'),
    d = g.development,
    upgrade = g.store.level === 1
  return (
    <>
      <div className="stages">
        {[1, 2, 3].map((i) => (
          <div key={i} className={i <= g.stage ? 'reached' : ''}>
            <Flag size={16} />
            <span>Этап {i}</span>
            <b>{stages[i]}</b>
          </div>
        ))}
      </div>
      <div className="two">
        <article className="panel">
          <div className="panel-title">
            <h2>
              <Flag />
              {upgrade ? 'Улучшить ларёк' : 'Открыть новую точку'}
            </h2>
          </div>
          <form
            className="pad"
            onSubmit={async (e) => {
              e.preventDefault()
              if (
                !confirm(
                  upgrade
                    ? 'Оплатить улучшение ларька?'
                    : 'Оплатить открытие и перевести стартовый капитал?',
                )
              )
                return
              const r = await act(
                '/stores/' + g.store.id + (upgrade ? '/upgrade' : '/branches'),
                upgrade ? undefined : { name },
              )
              if (r?.id) choose(r.id)
            }}
          >
            <p>
              {upgrade
                ? 'Склад на 500 единиц, 24 товара, до 24 правил и больше покупателей в день.'
                : 'Отдельный магазин со своей кассой, складом, правилами и спросом. До шести точек в сети.'}
            </p>
            <dl>
              <div>
                <dt>Игровой день</dt>
                <dd>
                  {g.day} / {d.min_day}
                </dd>
              </div>
              <div>
                <dt>Стоимость развития</dt>
                <dd>{rub(d.cost)}</dd>
              </div>
              {d.funding > 0 && (
                <div>
                  <dt>Финансирование точки</dt>
                  <dd>{rub(d.funding)}</dd>
                </div>
              )}
              <div>
                <dt>Баланс / требуется</dt>
                <dd>
                  {rub(g.store.balance)} / {rub(d.cost + d.funding)}
                </dd>
              </div>
            </dl>
            <progress
              value={Math.min(
                g.day / d.min_day,
                g.store.balance / (d.cost + d.funding),
                1,
              )}
              max={1}
            />
            {!upgrade && (
              <label>
                Название нового магазина
                <input
                  required
                  maxLength={60}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
            )}
            <button
              className="primary"
              disabled={!d.ready || g.stores.length >= 6}
            >
              {upgrade ? 'Улучшить до магазина' : 'Открыть магазин'}
            </button>
          </form>
        </article>
        <article className="panel fit">
          <div className="panel-title">
            <h2>
              <Store />
              Торговая сеть
            </h2>
            <span className="tag">{g.stores.length} / 6</span>
          </div>
          <Scene
            level={g.store.level}
            network={g.stage === 3}
            stock={g.inventory.reduce((s, p) => s + p.qty, 0)}
          />
          {g.stores.map((s) => (
            <button
              className="store-row"
              key={s.id}
              onClick={() => choose(s.id)}
            >
              <b>{s.name}</b>
              <span>{rub(s.balance)}</span>
            </button>
          ))}
        </article>
      </div>
    </>
  )
}
export function SettingsPage() {
  const { g, act } = useGame()
  return (
    <div className="two">
      <article className="panel">
        <div className="panel-title">
          <h2>
            <BookOpen />
            Как играть
          </h2>
        </div>
        <div className="pad">
          <ol>
            <li>Посмотрите корзину на кассе и закупите нужный товар.</li>
            <li>Обслужите покупателя и откройте запись продажи в журнале.</li>
            <li>
              Настройте автозакупку ходовых товаров. Проверьте правило вручную.
            </li>
            <li>
              Симулируйте неделю. Изучите выручку, дефицит и изменение весов.
            </li>
            <li>
              В разделе «Развитие» улучшите ларёк и откройте вторую точку.
            </li>
          </ol>
        </div>
      </article>
      <article className="panel fit">
        <div className="panel-title">
          <h2>
            <Settings />
            Прогресс игры
          </h2>
        </div>
        <div className="pad">
          <p>
            День {g.day} · {stages[g.stage]} · Точек {g.stores.length}
          </p>
          <p>
            Начало новой игры удалит магазины, операции и накопленную
            статистику.
          </p>
          <button
            className="danger-link"
            onClick={() => {
              if (
                confirm(
                  'Удалить весь игровой прогресс и начать новую игру с 30 000 ₽?',
                )
              )
                void act('/game/reset', { confirm: true })
            }}
          >
            Начать новую игру
          </button>
        </div>
      </article>
    </div>
  )
}
