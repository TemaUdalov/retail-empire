import { Fragment, useState } from 'react'
import { kinds, rub, sources, useGame } from './game'
import type { OperationView } from './types'

export function LedgerTable({ rows }: { rows: OperationView[] }) {
  const { g } = useGame(),
    [open, setOpen] = useState<number>()
  if (!rows.length)
    return <p className="empty">По выбранным условиям операций нет.</p>
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {[
              'Запись',
              'День / время',
              'Магазин',
              'Операция',
              'Товары',
              'Кол-во',
              'Сумма',
              'Источник',
            ].map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((o) => (
            <Fragment key={o.id}>
              <tr>
                <td>
                  <button
                    className="text-btn"
                    aria-expanded={open === o.id}
                    aria-label={
                      kinds[o.kind] + ' · ' + sources[o.source] + ' · №' + o.id
                    }
                    onClick={() => setOpen(open === o.id ? undefined : o.id)}
                  >
                    №{o.id}
                  </button>
                </td>
                <td>
                  День {o.day}
                  <small>{new Date(o.created).toLocaleString('ru-RU')}</small>
                </td>
                <td>{g.store.name}</td>
                <td>{kinds[o.kind]}</td>
                <td>{o.items.map((i) => i.name).join(', ') || '—'}</td>
                <td>{o.items.reduce((sum, i) => sum + i.qty, 0) || '—'}</td>
                <td className={o.delta > 0 ? 'positive' : ''}>
                  {rub(o.amount)}
                </td>
                <td>{sources[o.source]}</td>
              </tr>
              {open === o.id && (
                <tr>
                  <td colSpan={8} className="entry-details">
                    <b>
                      {o.note} · Изменение кассы {o.delta > 0 ? '+' : ''}
                      {rub(o.delta)}
                    </b>
                    {o.related_id && <p>Связанная операция №{o.related_id}</p>}
                    {o.items.map((i) => (
                      <p key={i.product_id}>
                        {i.name} · склад {i.stock_delta > 0 ? '+' : ''}
                        {i.stock_delta} шт. · цена {rub(i.price)} ·
                        себестоимость {rub(i.cost)} · сумма {rub(i.total)}
                      </p>
                    ))}
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  )
}
