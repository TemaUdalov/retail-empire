import { createContext, useContext } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Snapshot } from './types'

export const rub = (kopecks: number) =>
  new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(kopecks / 100)
export const kinds: Record<string, string> = {
  INITIAL_CAPITAL: 'Стартовый капитал',
  SALE: 'Продажа',
  PURCHASE: 'Закупка',
  WITHDRAWAL: 'Вывод игроку',
  UPGRADE: 'Улучшение',
  STORE_OPENING: 'Открытие точки',
  TRANSFER_IN: 'Перевод в точку',
  TRANSFER_OUT: 'Перевод из точки',
}
export const sources: Record<string, string> = {
  MANUAL: 'Вручную',
  SYSTEM: 'Система',
  AUTOMATION: 'Автозакупка',
  SIMULATION: 'Симуляция',
}
export const stages = ['', 'Ларёк', 'Магазин', 'Торговая сеть']
export async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch('/api' + url, init)
  } catch {
    throw new Error('Нет связи с сервером. Проверьте подключение.')
  }
  const body = await response.json().catch(() => ({}))
  if (!response.ok)
    throw new Error(body.message || 'Сервер недоступен. Повторите запрос.')
  return body
}
export function useReport<T>(url: string) {
  return useQuery({
    queryKey: [url],
    queryFn: () => request<T>(url),
    retry: 1,
    refetchInterval: (query) => (query.state.status === 'error' ? 4000 : false),
  })
}
export interface ActionResult {
  message: string
  id?: number
  summary?: Record<string, number>
}
export type Act = (
  path: string,
  body?: unknown,
  method?: string,
) => Promise<ActionResult | undefined>
export const GameContext = createContext<{
  g: Snapshot
  act: Act
  busy: boolean
  choose: (id: number) => void
}>({} as never)
export const useGame = () => useContext(GameContext)
export function State({ error }: { error?: Error | null }) {
  return error ? (
    <div role="alert" className="failure">
      {error.message}{' '}
      <button onClick={() => location.reload()}>Повторить</button>
    </div>
  ) : (
    <div className="skeleton" aria-label="Загрузка" />
  )
}
export function Pager({
  page,
  set,
  total,
  size = 25,
}: {
  page: number
  set: (p: number) => void
  total: number
  size?: number
}) {
  return (
    <div className="pager">
      <button disabled={page <= 1} onClick={() => set(page - 1)}>
        Назад
      </button>
      <span>Страница {page}</span>
      <button disabled={page * size >= total} onClick={() => set(page + 1)}>
        Далее
      </button>
    </div>
  )
}
