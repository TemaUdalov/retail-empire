import { lazy, Suspense, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BrowserRouter,
  NavLink,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom'
import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from '@tanstack/react-query'
import {
  Store,
  LayoutDashboard,
  Boxes,
  Truck,
  ReceiptText,
  ChartNoAxesCombined,
  Workflow,
  Activity,
  Flag,
  Settings,
  Menu,
  CalendarDays,
  Play,
  ChevronsUpDown,
  MapPin,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import {
  GameContext,
  State,
  request,
  useReport,
  rub,
  type ActionResult,
  type Act,
} from './game'
import type { Snapshot } from './types'
import { Home, Purchase, Inventory, History } from './tradePages'
const Analysis = lazy(() =>
  import('./managePages').then((module) => ({ default: module.Analysis })),
)
const Automation = lazy(() =>
  import('./managePages').then((module) => ({ default: module.Automation })),
)
const Demand = lazy(() =>
  import('./managePages').then((module) => ({ default: module.Demand })),
)
const Growth = lazy(() =>
  import('./managePages').then((module) => ({ default: module.Growth })),
)
const SettingsPage = lazy(() =>
  import('./managePages').then((module) => ({ default: module.SettingsPage })),
)
import './style.css'

const navigation = [
  { path: '/', title: 'Обзор', icon: LayoutDashboard },
  { path: '/inventory', title: 'Товары и склад', icon: Boxes },
  { path: '/purchases', title: 'Закупки', icon: Truck },
  { path: '/operations', title: 'Операции', icon: ReceiptText },
  { path: '/analytics', title: 'Аналитика', icon: ChartNoAxesCombined },
  { path: '/automation', title: 'Автоматизация', icon: Workflow },
  { path: '/adaptation', title: 'Адаптация', icon: Activity },
  { path: '/growth', title: 'Развитие', icon: Flag },
  { path: '/settings', title: 'Настройки', icon: Settings },
]
function Application() {
  const [sid, select] = useState<number | undefined>(),
    [mobile, setMobile] = useState(false)
  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(
    null,
  )
  const [dialog, setDialog] = useState(false),
    [days, setDays] = useState('7'),
    [seed, setSeed] = useState(''),
    [summary, setSummary] = useState<Record<string, number>>()
  const [busy, setBusy] = useState(false),
    lock = useRef(false),
    timer = useRef<ReturnType<typeof setTimeout>>()
  const retryKey = useRef<{ fingerprint: string; key: string }>()
  const query = useReport<Snapshot>('/game' + (sid ? '?store_id=' + sid : '')),
    g = query.data
  const cache = useQueryClient(),
    location = useLocation()
  const act: Act = async (path, body, method = 'POST') => {
    if (lock.current) return
    const fingerprint = JSON.stringify([path, body, method])
    if (retryKey.current?.fingerprint !== fingerprint)
      retryKey.current = { fingerprint, key: crypto.randomUUID() }
    lock.current = true
    setBusy(true)
    clearTimeout(timer.current)
    try {
      const result = await request<ActionResult>(path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': retryKey.current.key,
        },
        body: JSON.stringify(body),
      })
      retryKey.current = undefined
      if (path === '/game/reset') select(undefined)
      await cache.invalidateQueries()
      setToast({ text: result.message })
      return result
    } catch (e) {
      setToast({ text: (e as Error).message, error: true })
    } finally {
      setBusy(false)
      lock.current = false
      timer.current = setTimeout(() => setToast(null), 6500)
    }
  }
  const links = (start: number, end: number) =>
    navigation.slice(start, end).map(({ path, title, icon: Icon }) => (
      <NavLink end key={path} to={path} onClick={() => setMobile(false)}>
        <Icon size={18} />
        {title}
      </NavLink>
    ))
  const simulate = async () => {
    const r = await act('/game/simulate', {
      days: Number(days),
      seed: seed === '' ? null : Number(seed),
    })
    if (r?.summary) setSummary(r.summary)
  }
  return (
    <div className="app">
      {mobile && (
        <button
          className="scrim"
          aria-label="Закрыть меню"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className={mobile ? 'sidebar open' : 'sidebar'}>
        <div className="brand">
          <span>
            <Store size={24} />
          </span>
          Retail Empire
        </div>
        <nav>
          <small>ТОРГОВАЯ ТОЧКА</small>
          {links(0, 4)}
          <small>УПРАВЛЕНИЕ</small>
          {links(4, 8)}
        </nav>
        <div className="side-bottom">
          {links(8, 9)}
          <div className="profile">
            <span>И</span>
            <div>
              Предприниматель<small>Одиночная игра</small>
            </div>
          </div>
        </div>
      </aside>
      <main>
        <header>
          <button
            className="mobile-menu"
            aria-label="Открыть меню"
            onClick={() => setMobile(true)}
          >
            <Menu />
          </button>
          <div className="crumb">
            <Store size={16} /> Мой бизнес <b>/</b>{' '}
            <strong>
              {navigation.find((n) => n.path === location.pathname)?.title ||
                'Обзор'}
            </strong>
          </div>
          <div className="head-actions">
            <span className="day">
              <CalendarDays size={16} />
              День {g?.day ?? '…'}
            </span>
            <button
              className="primary"
              onClick={() => {
                setDialog(true)
                setSummary(undefined)
              }}
              disabled={!g || busy}
            >
              <Play size={15} /> Симуляция
            </button>
          </div>
        </header>
        {!g || query.error ? (
          <section className="content">
            <State error={query.error} />
            {sid && (
              <button onClick={() => select(undefined)}>К первой точке</button>
            )}
          </section>
        ) : (
          <GameContext.Provider value={{ g, act, busy, choose: select }}>
            <section className="content" key={g.store.id}>
              <div className="page-top">
                <div>
                  <div className="location">
                    <span /> Торговый квартал
                  </div>
                  <h1>
                    {location.pathname === '/'
                      ? 'Обзор бизнеса'
                      : navigation.find((n) => n.path === location.pathname)
                          ?.title || 'Обзор'}
                  </h1>
                </div>
                <label className="store-picker">
                  <MapPin size={16} />
                  <select
                    aria-label="Торговая точка"
                    value={g.store.id}
                    onChange={(e) => select(+e.target.value)}
                  >
                    {g.stores.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <ChevronsUpDown size={14} />
                </label>
              </div>
              <fieldset className="workspace" disabled={busy}>
                <Suspense fallback={<State />}>
                  <Routes>
                    <Route path="/" element={<Home />} />
                    <Route path="/inventory" element={<Inventory />} />
                    <Route path="/purchases" element={<Purchase />} />
                    <Route path="/operations" element={<History />} />
                    <Route path="/analytics" element={<Analysis />} />
                    <Route path="/automation" element={<Automation />} />
                    <Route path="/adaptation" element={<Demand />} />
                    <Route path="/growth" element={<Growth />} />
                    <Route path="/settings" element={<SettingsPage />} />
                    <Route path="*" element={<Home />} />
                  </Routes>
                </Suspense>
              </fieldset>
            </section>
          </GameContext.Provider>
        )}
      </main>
      {toast && (
        <div
          role={toast.error ? 'alert' : 'status'}
          className={'toast ' + (toast.error ? 'bad' : '')}
        >
          {toast.error ? <AlertCircle /> : <CheckCircle2 />}
          {toast.text}
          <button
            aria-label="Закрыть уведомление"
            onClick={() => setToast(null)}
          >
            <X size={16} />
          </button>
        </div>
      )}
      {dialog && (
        <div className="overlay">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sim-title"
          >
            <div className="panel-title">
              <h2 id="sim-title">Симуляция дней</h2>
              <button
                disabled={busy}
                aria-label="Закрыть"
                onClick={() => setDialog(false)}
              >
                <X size={17} />
              </button>
            </div>
            {summary ? (
              <>
                <p>Завершено дней · {summary.days}</p>
                <dl>
                  {Object.entries({
                    Покупатели: summary.customers,
                    Продажи: summary.sales,
                    'Неудовлетворённые запросы': summary.unmet,
                    Выручка: rub(summary.revenue),
                    Расходы: rub(summary.expenses),
                    Автозакупки: summary.automations,
                    'Изменения весов': summary.changes,
                  }).map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
                <button
                  className="primary wide"
                  onClick={() => setDialog(false)}
                >
                  Готово
                </button>
              </>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void simulate()
                }}
              >
                <p>
                  Все точки проживут выбранный период. Покупатели, поставки и
                  выручка попадут в журнал.
                </p>
                <div className="chips">
                  {[1, 7, 30].map((d) => (
                    <button
                      type="button"
                      className={days === String(d) ? 'active' : ''}
                      key={d}
                      onClick={() => setDays(String(d))}
                    >
                      {d} дн.
                    </button>
                  ))}
                </div>
                <label>
                  Количество дней
                  <input
                    autoFocus
                    type="number"
                    min="1"
                    max="30"
                    required
                    value={days}
                    onChange={(e) => setDays(e.target.value)}
                  />
                </label>
                <label>
                  Seed для повтора (необязательно)
                  <input
                    type="number"
                    value={seed}
                    onChange={(e) => setSeed(e.target.value)}
                  />
                </label>
                <button disabled={busy} className="primary wide">
                  {busy ? 'Идёт симуляция…' : 'Запустить'}
                </button>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
const client = new QueryClient({
  defaultOptions: { queries: { staleTime: 15000, refetchOnWindowFocus: true } },
})
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}>
    <BrowserRouter>
      <Application />
    </BrowserRouter>
  </QueryClientProvider>,
)
