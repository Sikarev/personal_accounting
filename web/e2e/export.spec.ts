import { type Page, type Route } from '@playwright/test'

import { ru as t } from '../src/shared/i18n/ru.ts'
import {
  expect,
  test,
  API,
  enlargeFont,
  expectNoAxeViolations,
  fontsReady,
  horizontalOverflow,
  meFixture,
  mockFeedApi,
  mockSignedIn,
  mockSignedOut,
  problem,
  transaction,
} from './support.ts'

// Экспорт: «Настройки → Данные» (полный архив) и «Скачать CSV» в ленте. Файл скачивается
// через fetch → Blob → временная ссылка, поэтому ошибки (429, сеть, 401) — тостом или
// переходом на вход, а не скачанным JSON.

const NOW = new Date('2026-11-23T12:00:00+03:00')

const EXPORT_ALL = `**${API}/export/all`
const isExportTransactions = (url: URL) => url.pathname === `${API}/export/transactions`

/** Ответ с файлом, как у API: `Content-Disposition` с именем, `no-store`. */
function file(route: Route, name: string, contentType: string, body: string | Buffer) {
  return route.fulfill({
    status: 200,
    contentType,
    headers: {
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'no-store',
    },
    body,
  })
}

const zip = (route: Route) =>
  file(route, 'export-2026-11-23.zip', 'application/zip', Buffer.from('PK\u0003\u0004 zip'))
const csv = (route: Route) =>
  file(route, 'operations-2026-11-23.csv', 'text/csv; charset=utf-8', '﻿Дата;Вид\r\n')

/**
 * Выгрузка отвечает, только когда тест разрешит (`release`): видно индикатор и фокус
 * во время долгого ответа. `requests` — сколько запросов пришло.
 */
async function slowExport(
  page: Page,
  url: string | ((url: URL) => boolean),
  respond: (route: Route) => Promise<void>,
) {
  let count = 0
  let release!: () => void
  const released = new Promise<void>((resolve) => (release = resolve))
  await page.route(url, async (route) => {
    count += 1
    await released
    await respond(route)
  })
  return { release: () => release(), requests: () => count }
}

/**
 * Через 300 мс — индикатор (`aria-busy`), а кнопка не выключается и не теряет фокус
 * (у Mantine `loading` делал её disabled, и фокус уходил на body).
 */
async function expectBusyAndFocused(page: Page, button: ReturnType<Page['getByRole']>) {
  await expect(button).toHaveAttribute('aria-busy', 'true')
  await expect(button).toBeEnabled()
  await expect(button).toBeFocused()
  await page.waitForTimeout(400)
  await expect(button).toBeFocused()
}

/** Тосты Mantine — в портале, вне <main>. */
const toast = (page: Page) => page.locator('.mantine-Notification-root')

// ——— «Настройки → Данные» ———

async function openData(page: Page) {
  await page.goto('/settings/data')
  await expect(page.getByRole('heading', { level: 1, name: t.data.title })).toBeVisible()
  await fontsReady(page)
}

const downloadAll = (page: Page) => page.getByRole('button', { name: t.data.download })

test.describe('Настройки → Данные', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(NOW)
    await mockSignedIn(page)
  })

  test('скриншот', { tag: '@visual' }, async ({ page }) => {
    await openData(page)
    await expect(page).toHaveScreenshot('data.png', { fullPage: true })
  })

  test('скриншот при шрифте 200 %', { tag: '@visual' }, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Крупный шрифт важен на узком экране')
    await openData(page)
    await enlargeFont(page)
    expect(await horizontalOverflow(page)).toBe(0)
    await expect(page).toHaveScreenshot('data-font-200.png', { fullPage: true })
  })

  test(
    'из меню настроек; архив скачивается с именем от сервера',
    { tag: '@a11y' },
    async ({ page }) => {
      let requests = 0
      await page.route(EXPORT_ALL, (route) => {
        requests += 1
        return zip(route)
      })
      await page.goto('/settings')
      await page
        .getByRole('main')
        .getByRole('link', { name: new RegExp(t.data.title) })
        .click()
      await expect(page).toHaveURL(/\/settings\/data$/)
      await expect(page.getByRole('heading', { level: 1, name: t.data.title })).toBeVisible()
      // Одиночному пользователю про чужие личные счета не рассказываем.
      await expect(page.getByText(t.data.familyNote)).toHaveCount(0)
      await expectNoAxeViolations(page)

      const download = page.waitForEvent('download')
      await downloadAll(page).click()
      expect((await download).suggestedFilename()).toBe('export-2026-11-23.zip')
      expect(requests).toBe(1)
      // Успех — тихий: браузер сам показывает скачанный файл.
      await expect(toast(page)).toHaveCount(0)
      await expect(downloadAll(page)).toBeEnabled()
    },
  )

  test('в семье — объяснение про личные счета других', { tag: '@a11y' }, async ({ page }) => {
    const me = meFixture()
    await mockSignedIn(page, { ...me, family: { ...me.family, memberCount: 2 } })
    await openData(page)
    await expect(page.getByText(t.data.familyNote)).toBeVisible()
  })

  test(
    'долгая выгрузка: индикатор, фокус остаётся на кнопке, повторное нажатие — без запроса',
    { tag: '@a11y' },
    async ({ page }) => {
      const slow = await slowExport(page, EXPORT_ALL, zip)
      await openData(page)
      await downloadAll(page).focus()
      await page.keyboard.press('Enter')
      await expectBusyAndFocused(page, downloadAll(page))
      await page.keyboard.press('Enter')
      const download = page.waitForEvent('download')
      slow.release()
      await download
      expect(slow.requests()).toBe(1)
      await expect(downloadAll(page)).not.toHaveAttribute('aria-busy')
      await expect(downloadAll(page)).toBeFocused()
    },
  )

  test('лимит: 429 — когда можно повторить', { tag: '@a11y' }, async ({ page }) => {
    await page.route(EXPORT_ALL, (route) =>
      problem(route, 429, 'too_many_requests', { retryAfter: 1800 }),
    )
    await openData(page)
    let downloads = 0
    page.on('download', () => (downloads += 1))
    await downloadAll(page).click()
    await expect(toast(page)).toContainText(t.download.failed)
    // Между числом и словом — неразрывный пробел (\s его покрывает).
    await expect(toast(page)).toContainText(/слишком много\. Попробуйте через 30\sминут\./)
    await expectNoAxeViolations(page)
    // Файл с Problem JSON не скачался.
    expect(downloads).toBe(0)
  })

  test('нет связи — тост', { tag: '@a11y' }, async ({ page }) => {
    await page.route(EXPORT_ALL, (route) => route.abort('internetdisconnected'))
    await openData(page)
    await downloadAll(page).click()
    await expect(toast(page)).toContainText(t.errors.network)
  })

  test('сессия кончилась — на вход с возвратом сюда', { tag: '@a11y' }, async ({ page }) => {
    await page.route(EXPORT_ALL, (route) => problem(route, 401, 'unauthorized'))
    await openData(page)
    // Сессия кончилась и для `/me`: иначе экран входа вернул бы обратно.
    await mockSignedOut(page)
    await downloadAll(page).click()
    await expect(page).toHaveURL(/\/login\?next=%2Fsettings%2Fdata$/)
  })
})

// ——— Лента: «Скачать CSV» ———

async function setupFeed(
  page: Page,
  items = [transaction({ date: '2026-11-23', comment: 'Кофе' })],
) {
  await page.clock.setFixedTime(NOW)
  await mockSignedIn(page)
  await mockFeedApi(page, { transactions: items })
}

async function openFeed(page: Page, query = '') {
  await page.goto(`/transactions${query}`)
  await expect(page.getByRole('heading', { level: 1, name: t.nav.transactions })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: t.dates.today })).toBeVisible()
  await fontsReady(page)
}

/** Desktop — кнопка в заголовке; mobile — пункт меню «Ещё действия». */
async function startExport(page: Page, isMobile: boolean) {
  if (isMobile) {
    await page.getByRole('button', { name: t.feed.moreActions }).click()
    await page.getByRole('menuitem', { name: t.feed.exportCsv }).click()
  } else {
    await page.getByRole('button', { name: t.feed.exportCsv }).click()
  }
}

test.describe('лента: Скачать CSV', () => {
  test('выгружает текущую выборку с фильтрами', { tag: '@a11y' }, async ({ page, isMobile }) => {
    await setupFeed(page)
    const requests: URLSearchParams[] = []
    await page.route(isExportTransactions, (route) => {
      requests.push(new URL(route.request().url()).searchParams)
      return csv(route)
    })
    await openFeed(page, '?kind=expense&from=2026-11-01&to=2026-11-30&q=%D0%BA%D0%BE%D1%84%D0%B5')

    await expectNoAxeViolations(page)

    const download = page.waitForEvent('download')
    await startExport(page, isMobile)
    expect((await download).suggestedFilename()).toBe('operations-2026-11-23.csv')
    expect(requests).toHaveLength(1)
    const params = requests[0]
    expect(params.getAll('kind')).toEqual(['expense'])
    expect(params.get('from')).toBe('2026-11-01')
    expect(params.get('to')).toBe('2026-11-30')
    expect(params.get('q')).toBe('кофе')
    // Курсор и размер страницы ленты к выгрузке не относятся.
    expect(params.has('cursor')).toBe(false)
    expect(params.has('limit')).toBe(false)
    await expect(toast(page)).toHaveCount(0)
  })

  test(
    'долгая выгрузка: фокус остаётся на кнопке во время и после',
    { tag: '@a11y' },
    async ({ page, isMobile }) => {
      await setupFeed(page)
      const slow = await slowExport(page, isExportTransactions, csv)
      await openFeed(page)
      // Desktop — «Скачать CSV»; mobile — после выбора пункта фокус возвращается на «Ещё действия».
      const button = page.getByRole('button', {
        name: isMobile ? t.feed.moreActions : t.feed.exportCsv,
      })
      await button.focus()
      await page.keyboard.press('Enter')
      if (isMobile) {
        // Меню открылось — стрелкой к пункту, Enter выбирает.
        await expect(page.getByRole('menuitem', { name: t.feed.exportCsv })).toBeVisible()
        await page.keyboard.press('ArrowDown')
        await expect(page.getByRole('menuitem', { name: t.feed.exportCsv })).toBeFocused()
        await page.keyboard.press('Enter')
      }
      await expectBusyAndFocused(page, button)
      const download = page.waitForEvent('download')
      slow.release()
      await download
      expect(slow.requests()).toBe(1)
      await expect(button).not.toHaveAttribute('aria-busy')
      await expect(button).toBeFocused()
    },
  )

  test('выгрузка уже идёт: 429 — тост с временем', { tag: '@a11y' }, async ({ page, isMobile }) => {
    await setupFeed(page)
    await page.route(isExportTransactions, (route) =>
      problem(route, 429, 'too_many_requests', { retryAfter: 5 }),
    )
    await openFeed(page)
    await startExport(page, isMobile)
    await expect(toast(page)).toContainText(/Выгрузка уже идёт.*через 5\sсекунд\./)
  })

  test('нет связи — тост', { tag: '@a11y' }, async ({ page, isMobile }) => {
    await setupFeed(page)
    await page.route(isExportTransactions, (route) => route.abort('internetdisconnected'))
    await openFeed(page)
    await startExport(page, isMobile)
    await expect(toast(page)).toContainText(t.errors.network)
  })

  test('пустая выборка — выгружать нечего, действия нет', { tag: '@a11y' }, async ({ page }) => {
    await setupFeed(page)
    await page.goto('/transactions?q=%D0%BD%D0%B5%D1%82')
    await expect(page.getByText(t.feed.nothingFoundTitle)).toBeVisible()
    await expect(page.getByRole('button', { name: t.feed.exportCsv })).toHaveCount(0)
    await expect(page.getByRole('button', { name: t.feed.moreActions })).toHaveCount(0)
  })

  test('меню на mobile — скриншот', { tag: '@visual' }, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Меню «Ещё действия» — только на mobile')
    await setupFeed(page)
    await openFeed(page)
    await page.getByRole('button', { name: t.feed.moreActions }).click()
    await expect(page.getByRole('menuitem', { name: t.feed.exportCsv })).toBeVisible()
    await expect(page).toHaveScreenshot('feed-export-menu.png')
  })
})
