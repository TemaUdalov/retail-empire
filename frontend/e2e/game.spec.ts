import { test, expect, type Page } from '@playwright/test'
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { resolve } from 'node:path'
import { mkdirSync } from 'node:fs'
import { preview, type PreviewServer } from 'vite'
let frontend: PreviewServer

const backend = resolve('../backend'),
  shots = resolve('../docs/screenshots')
let server: ChildProcessWithoutNullStreams
function ready(): Promise<void> {
  return new Promise((ok, fail) => {
    const timeout = setTimeout(() => {
      cleanup()
      fail(new Error('Backend readiness timed out'))
    }, 60000)
    const read = (chunk: Buffer) => {
      if (chunk.toString().includes('RETAIL_READY')) {
        cleanup()
        ok()
      }
    }
    const closed = () => {
      cleanup()
      fail(new Error('Isolated backend exited early'))
    }
    const cleanup = () => {
      clearTimeout(timeout)
      server.stdout.off('data', read)
      server.off('exit', closed)
    }
    server.stdout.on('data', read)
    server.once('exit', closed)
  })
}
test.beforeAll(async () => {
  const python = resolve(
    backend,
    process.platform === 'win32'
      ? '.venv/Scripts/python.exe'
      : '.venv/bin/python',
  )
  server = spawn(python, ['tests/browser_server.py'], {
    cwd: backend,
    stdio: 'pipe',
    env: { ...process.env, PYTHONUTF8: '1' },
  })
  server.stderr.on('data', (data) => process.stderr.write(data))
  await ready()
  frontend = await preview({
    preview: {
      host: '127.0.0.1',
      port: 5184,
      strictPort: true,
      proxy: { '/api': 'http://127.0.0.1:8011' },
    },
  })
  mkdirSync(shots, { recursive: true })
})
test.afterAll(async () => {
  if (frontend) {
    frontend.httpServer.closeAllConnections()
    await new Promise<void>((ok) => frontend.httpServer.close(() => ok()))
  }
  if (!server || server.exitCode !== null) return
  const finished = new Promise<void>((ok) => server.once('exit', () => ok()))
  server.stdin.end('stop\n')
  await finished
})
test.afterEach(({}, info) => {
  for (const error of info.errors) console.error(error.message)
})
async function capture(page: Page, name: string) {
  await expect(page.locator('.skeleton')).toHaveCount(0)
  await page.evaluate(()=>document.fonts.ready.then(()=>true))
  await page.mouse.move(5, 5)
  const toast = page.getByRole('button', { name: 'Закрыть уведомление' })
  if (await toast.count()) await toast.click()
  await page.screenshot({
    path: resolve(shots, name + '.png'),
    fullPage: true,
    animations: 'disabled',
  })
}
test('От первой поставки до сети с повторным запуском сервера', async ({
  page,
  request,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('dialog', (dialog) => dialog.accept())
  const game = async () => (await request.get('/api/game')).json()
  const go = async (name: string) => {
    await page
      .locator('.sidebar')
      .getByRole('link', { name, exact: true })
      .click()
    await expect(
      page.getByRole('heading', {
        name: name === 'Обзор' ? 'Обзор бизнеса' : name,
        exact: true,
        level: 1,
      }),
    ).toBeVisible()
  }
  await page.goto('/')
  await expect(
    page.getByRole('heading', { name: 'Обзор бизнеса' }),
  ).toBeVisible()
  const initial = await game(),
    sid = initial.store.id,
    base = '/api/stores/' + sid
  expect(initial.store.balance).toBe(3000000)
  await capture(page, '01-dashboard')
  await page
    .locator('.scene-card')
    .screenshot({ path: resolve(shots, '02-kiosk.png') })
  await page.getByRole('link', { name: 'Закупить товар' }).click()
  await page.getByLabel('Количество, шт.').fill('10')
  await page.getByRole('button', { name: 'Подтвердить закупку' }).click()
  await expect(page.getByRole('status')).toContainText('Поставка принята')
  let s = await game()
  expect(s.inventory[0].qty).toBe(10)
  expect(s.store.balance).toBe(2966000)
  await go('Обзор')
  await page.getByRole('button', { name: 'Обслужить покупателя' }).click()
  await expect(page.getByRole('status')).toContainText('обслужен')
  s = await game()
  expect(s.inventory[0].qty).toBe(9)
  expect(s.store.balance).toBe(2971500)
  await go('Товары и склад')
  await capture(page, '03-inventory')
  await go('Операции')
  await page.getByRole('button', { name: /Продажа.*Вручную/ }).click()
  await expect(page.getByText(/склад -1 шт/)).toBeVisible()
  await capture(page, '04-operations')
  await go('Аналитика')
  await expect(page.getByText('Деньги и остатки совпадают')).toBeVisible()
  await go('Автоматизация')
  await page.getByLabel('Остаток ниже').fill('9')
  await page.getByRole('button', { name: 'Создать правило' }).click()
  await expect(
    page.getByRole('button', { name: 'Проверить', exact: true }),
  ).toBeVisible()
  // Sell one unit so that the rule crosses its threshold.
  expect(
    (
      await request.post(base + '/sales', {
        data: { items: [{ product_id: 1, qty: 1 }] },
      })
    ).ok(),
  ).toBeTruthy()
  await page.reload()
  await expect(page.getByText(/Остаток 8 ниже порога 9/)).toBeVisible()
  await capture(page, '06-automation')
  await page.getByRole('button', { name: 'Симуляция', exact: true }).click()
  await page.getByLabel('Seed для повтора').fill('42')
  await page.getByRole('button', { name: 'Запустить', exact: true }).click()
  await expect(page.getByText('Завершено дней · 7')).toBeVisible()
  await page.getByRole('button', { name: 'Готово' }).click()
  expect(
    (await (await request.get(base + '/operations')).json()).total,
  ).toBeGreaterThan(12)
  await go('Адаптация')
  await expect(
    page.getByRole('cell', { name: /Доля запрошенных/ }).first(),
  ).toBeVisible()
  expect(
    (await game()).inventory.some(
      (p: { multiplier: number }) => p.multiplier !== 1,
    ),
  ).toBeTruthy()
  await capture(page, '07-adaptation')
  const log = await (await request.get(base + '/operations')).json()
  await page.getByRole('button', { name: 'Сбросить адаптацию' }).click()
  await expect(page.getByRole('status')).toContainText('восстановлены')
  expect(
    (await game()).inventory.every(
      (p: { multiplier: number }) => p.multiplier === 1,
    ),
  ).toBeTruthy()
  expect(await (await request.get(base + '/operations')).json()).toEqual(log)
  await go('Развитие')
  await capture(page, '08-growth')
  await page.getByRole('button', { name: 'Улучшить до магазина' }).click()
  await expect(page.getByRole('status')).toContainText('стал магазином')
  await page
    .getByRole('button', { name: 'Открыть магазин', exact: true })
    .click()
  await expect(page.getByRole('status')).toContainText('Новая точка открыта')
  expect((await game()).stores.length).toBe(2)
  await capture(page, '09-network')
  await go('Аналитика')
  await page.getByLabel('Область аналитики').selectOption('network')
  await page.getByLabel('Сумма из кассы точки, ₽').fill('125')
  await page.getByRole('button', { name: 'Вывести деньги' }).click()
  await expect(page.getByRole('status')).toContainText('переведены')
  await expect(page.getByText('Деньги и остатки совпадают')).toBeVisible()
  await capture(page, '05-analytics')
  const snapshot = await game()
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'Аналитика', level: 1 }),
  ).toBeVisible()
  expect(await game()).toEqual(snapshot)
  const restarted = ready()
  server.stdin.write('restart\n')
  await restarted
  expect(await game()).toEqual(snapshot)
  await go('Обзор')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByRole('button', { name: 'Открыть меню' })).toBeVisible()
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy()
  await capture(page, '10-mobile')
  await page.getByRole('button', { name: 'Открыть меню' }).click()
  await go('Товары и склад')
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy()
  expect(errors).toEqual([])
  await page.route('**/api/game*', (r) => r.abort())
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('Нет связи')
  await page.unroute('**/api/game*')
  await expect(
    page.getByRole('heading', { name: 'Товары и склад', level: 1 }),
  ).toBeVisible({ timeout: 20000 })
})

test('Каталог, изменение цены и настройка правил на планшете', async ({page,request})=>{
  expect((await request.post('/api/game/reset',{data:{confirm:true}})).ok()).toBeTruthy()
  await page.setViewportSize({width:1024,height:768})
  await page.goto('/inventory')
  await page.getByLabel('Поиск товара').fill('Молоко')
  const row=page.locator('tbody tr')
  await expect(row).toHaveCount(1)
  await row.locator('.text-btn').click()
  await page.getByLabel('Цена в рублях').fill('101.50')
  await page.getByRole('button',{name:'Сохранить',exact:true}).click()
  await expect(page.getByRole('status')).toContainText('Новая цена сохранена')
  expect((await (await request.get('/api/game')).json()).inventory[1].price).toBe(10150)
  await page.getByLabel('Поиск товара').fill('несуществующий')
  await expect(page.getByText('Товары не найдены.')).toBeVisible()
  await page.locator('.sidebar').getByRole('link',{name:'Автоматизация'}).click()
  await page.getByRole('button',{name:'Создать правило'}).click()
  await page.getByRole('button',{name:'Изменить',exact:true}).click()
  await page.getByLabel('Закупить, шт.').fill('9')
  await page.getByRole('button',{name:'Сохранить изменения'}).click()
  await expect(page.getByText(/заказать 9 шт/)).toBeVisible()
  await page.getByRole('button',{name:'Отключить',exact:true}).click()
  await page.getByRole('button',{name:'Проверить',exact:true}).click()
  await expect(page.getByRole('cell',{name:'Правило отключено'})).toBeVisible()
  page.once('dialog',dialog=>dialog.accept())
  await page.getByRole('button',{name:'Удалить',exact:true}).click()
  await expect(page.getByText('Создайте первое правило для автоматической поставки.')).toBeVisible()
  await page.locator('.sidebar').getByRole('link',{name:'Настройки'}).click()
  page.once('dialog',dialog=>dialog.dismiss())
  await page.getByRole('button',{name:'Начать новую игру'}).click()
  expect((await (await request.get('/api/game')).json()).inventory[1].price).toBe(10150)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy()
})
