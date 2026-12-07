import { expect, test } from '@playwright/test'

import { ru as t } from '../src/shared/i18n/ru.ts'
import { API, mockSignedIn } from './support.ts'

// PWA (requirements.md §7): манифест, service worker с кэшем оболочки, запуск без сети.
// В остальных спеках service worker заблокирован (playwright.config.ts), здесь — включён.
// Скриншотов нет, от темы и ширины проверка не зависит — один проект.

test.use({ serviceWorkers: 'allow' })

test.skip(
  ({ browserName, isMobile, colorScheme }) =>
    browserName !== 'chromium' || isMobile || colorScheme !== 'light',
  'Service worker не зависит от темы и ширины — достаточно desktop-light',
)

test('манифест: имя, иконки, цвета', async ({ page }) => {
  await mockSignedIn(page)
  await page.goto('/')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  expect(href).toBeTruthy()
  const manifest = await (await page.request.get(href!)).json()
  expect(manifest).toMatchObject({
    name: t.app.name,
    short_name: 'Бухгалтерия',
    display: 'standalone',
    start_url: '/',
    lang: 'ru',
  })
  expect(manifest.short_name.length).toBeLessThanOrEqual(12)
  const sizes = manifest.icons.map((i: { sizes: string; purpose?: string }) =>
    [i.sizes, i.purpose ?? 'any'].join(' '),
  )
  expect(sizes).toEqual(['192x192 any', '512x512 any', '512x512 maskable'])
  for (const icon of manifest.icons) {
    const res = await page.request.get(icon.src)
    expect(res.ok(), icon.src).toBe(true)
    expect(res.headers()['content-type']).toBe('image/png')
  }
})

test('оболочка открывается без сети; ответы /api не кэшируются', async ({ page, context }) => {
  await mockSignedIn(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: t.nav.home })).toBeVisible()
  // Первая установка: service worker активируется, но страницу берёт под управление
  // только со следующей загрузки (без clientsClaim — так новые версии не подменяют
  // открытую вкладку на лету).
  await page.evaluate(() => navigator.serviceWorker.ready)
  const me = page.waitForResponse((r) => new URL(r.url()).pathname === `${API}/me`)
  await page.reload()
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  // Запрос к API идёт мимо service worker…
  expect((await me).fromServiceWorker()).toBe(false)
  await expect(page.getByRole('heading', { level: 1, name: t.nav.home })).toBeVisible()
  // …и в его кэш ничего из /api не попадает: там только файлы сборки.
  const cached = await page.evaluate(async () => {
    const urls: string[] = []
    for (const name of await caches.keys()) {
      const cache = await caches.open(name)
      for (const request of await cache.keys()) urls.push(new URL(request.url).pathname)
    }
    return urls
  })
  expect(cached).toContain('/index.html')
  expect(cached.filter((u) => u.startsWith('/api') || u === '/healthz')).toEqual([])

  // Без сети: адрес SPA открывается из кэша оболочки, а не страницей ошибки браузера.
  await context.setOffline(true)
  await page.goto('/transactions')
  await expect(page.getByRole('status').filter({ hasText: t.network.offlineTitle })).toBeVisible()
  // Вход ещё не проверен (/me на паузе до появления сети) — экран «Нет соединения».
  await expect(page.getByRole('heading', { level: 1, name: t.network.offlineTitle })).toBeVisible()

  // Сеть вернулась — /me выполняется сам, открывается экран.
  await context.setOffline(false)
  await expect(page.getByRole('heading', { level: 1, name: t.nav.transactions })).toBeVisible()
})
