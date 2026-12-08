import { type BrowserContext, type Page } from '@playwright/test'

import { ru as t } from '../src/shared/i18n/ru.ts'
import {
  expect,
  test,
  API,
  enlargeFont,
  existingAccount,
  expectNoAxeViolations,
  fontsReady,
  horizontalOverflow,
  mockFeedApi,
  mockSignedIn,
  mockSignedOut,
  mockTransactionsApi,
  transaction,
} from './support.ts'

// Состояние «Нет сети» (ux.md, §4): плашка «Нет соединения» на всех экранах и явная
// блокировка отправки форм. Сеть выключается через context.setOffline — браузер сам
// меняет navigator.onLine и шлёт события offline/online, как на телефоне.

const food = {
  id: '01a1faf8-0000-7000-8000-000000000051',
  kind: 'expense',
  parentId: null,
  name: 'Продукты',
  sortOrder: 1,
  archivedAt: null,
}

async function mockApi(page: Page) {
  await mockSignedIn(page)
  return mockTransactionsApi(page, {
    accounts: [existingAccount],
    categories: [food],
    defaults: {
      expenseAccountId: existingAccount.id,
      incomeAccountId: null,
      transfer: null,
      frequentCategories: { expense: [food.id], income: [] },
    },
  })
}

/** Плашка — живая область `role="status"` с текстом «Нет соединения». */
const banner = (page: Page) => page.getByRole('status').filter({ hasText: t.network.offlineTitle })

async function openHome(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await fontsReady(page)
}

test.describe('плашка «Нет соединения»', () => {
  test('скриншот: главная без сети', { tag: '@visual' }, async ({ page, context }) => {
    await mockApi(page)
    await openHome(page)
    await context.setOffline(true)
    await expect(banner(page)).toBeVisible()
    await expect(page).toHaveScreenshot('offline-home.png')
  })

  test('скриншот при шрифте 200 %', { tag: '@visual' }, async ({ page, context, isMobile }) => {
    test.skip(!isMobile, 'Крупный шрифт важен на узком экране')
    await mockApi(page)
    await openHome(page)
    await enlargeFont(page)
    await context.setOffline(true)
    await expect(banner(page)).toBeVisible()
    await expect(page).toHaveScreenshot('offline-home-font-200.png')
  })

  test('скриншот: вход без сети', { tag: '@visual' }, async ({ page, context }) => {
    await mockSignedOut(page)
    await page.goto('/login')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await fontsReady(page)
    await context.setOffline(true)
    await expect(banner(page)).toBeVisible()
    await expect(page).toHaveScreenshot('offline-login.png')
  })

  test(
    'доступность; исчезает с возвращением сети, данные перечитываются',
    { tag: '@a11y' },
    async ({ page, context }) => {
      // Часы под управлением теста: «прошло больше staleTime» без ожидания.
      await page.clock.install()
      await mockApi(page)
      let accountRequests = 0
      page.on('request', (r) => {
        if (new URL(r.url()).pathname === `${API}/accounts` && r.method() === 'GET') {
          accountRequests += 1
        }
      })
      await openHome(page)
      await expect(page.getByText(existingAccount.name).first()).toBeVisible()
      // Фокус на кнопке меню до обрыва — плашка его не забирает.
      const nav = page.getByRole('navigation', { name: t.nav.label })
      const transactionsLink = nav.getByRole('link', { name: t.nav.transactions })
      await transactionsLink.focus()

      await context.setOffline(true)
      await expect(banner(page)).toBeVisible()
      await expect(banner(page)).toContainText(t.network.offlineDescription)
      await expect(transactionsLink).toBeFocused()
      await expectNoAxeViolations(page)
      expect(await horizontalOverflow(page)).toBe(0)

      // Без сети прошло больше staleTime (30 с) — данные устарели.
      await page.clock.fastForward(31_000)
      const before = accountRequests
      await context.setOffline(false)
      await expect(banner(page)).toHaveCount(0)
      // Сеть вернулась — устаревшие данные перечитываются (refetchOnReconnect).
      await expect.poll(() => accountRequests).toBeGreaterThan(before)
    },
  )

  test('шрифт 200 %: нет горизонтального скролла', { tag: '@a11y' }, async ({ page, context }) => {
    await mockApi(page)
    await openHome(page)
    await enlargeFont(page)
    await context.setOffline(true)
    await expect(banner(page)).toBeVisible()
    expect(await horizontalOverflow(page)).toBe(0)
    // Плашка — над нижней панелью, не закрывает её (на mobile; высоты панели в режиме
    // крупного шрифта — global.css).
    const footer = page.locator('[data-app-bottom-nav]')
    if (await footer.count()) {
      const bannerBox = (await banner(page).boundingBox())!
      const footerBox = (await footer.boundingBox())!
      expect(bannerBox.y + bannerBox.height).toBeLessThanOrEqual(footerBox.y + 0.5)
    }
  })
})

test.describe('блокировка отправки', () => {
  test(
    'быстрый ввод: без сети не отправляет, объясняет и сохраняет введённое',
    { tag: '@a11y' },
    async ({ page, context, isMobile }) => {
      const api = await mockApi(page)
      await openHome(page)
      // На desktop форма быстрого ввода — прямо на главной, на mobile — окно по «+».
      let form = page.getByRole('main')
      if (isMobile) {
        await page
          .getByRole('navigation', { name: t.nav.label })
          .getByRole('button', { name: t.nav.addTransaction })
          .click()
        form = page.getByRole('dialog', { name: t.quickAdd.title })
      }
      const amount = form.getByRole('textbox', { name: t.transactions.amount, exact: true })
      await amount.click()
      await page.keyboard.type('590')
      // Чип категории: input у Mantine скрыт, нажимаем на подпись.
      await form.getByRole('radio', { name: food.name, exact: true }).locator('..').click()

      await context.setOffline(true)
      const submit = form.getByRole('button', { name: t.transactions.submit.expense })
      // Кнопка выглядит неактивной, но остаётся в порядке фокуса (техдолг №57).
      await expect(submit).toHaveAttribute('aria-disabled', 'true')
      // Не disabled: toBeEnabled учитывает aria-disabled, поэтому проверяем свойство.
      await expect(submit).toHaveJSProperty('disabled', false)
      await expect(submit).toHaveAccessibleDescription(t.network.submitBlocked)

      // Enter в поле суммы — запроса нет, пояснение объявляется (role="alert").
      await amount.press('Enter')
      await expect(
        form.getByRole('alert').filter({ hasText: t.network.submitBlocked }),
      ).toBeVisible()
      await expect(amount).toHaveValue('590')
      await expect(amount).toBeFocused()

      // Нажатие на кнопку — тоже без запроса; фокус остаётся на ней.
      await submit.focus()
      await page.keyboard.press('Enter')
      await expect(submit).toBeFocused()
      expect(api.created).toEqual([])
      await expectNoAxeViolations(page)

      // Сеть вернулась — то же введённое отправляется.
      await context.setOffline(false)
      await expect(submit).not.toHaveAttribute('aria-disabled')
      await expect(form.getByText(t.network.submitBlocked)).toHaveCount(0)
      await submit.click()
      await expect.poll(() => api.created.length).toBe(1)
      expect(api.created[0]).toMatchObject({ kind: 'expense', amount: 59_000 })
    },
  )
})

// Изменения без сети не ставятся на паузу (mutations.networkMode: 'always'): сразу
// ошибка «Нет связи» по обычному пути — откат и тост, ничего не уходит позже само.
test.describe('действия без сети', () => {
  const toast = (page: Page, text: string) =>
    page.locator('.mantine-Notification-root').filter({ hasText: text })

  /**
   * Выключатель сети. context.setOffline меняет navigator.onLine и шлёт события, но
   * обработчики page.route отвечают и «без сети» — поэтому, пока сеть выключена, запросы
   * к API обрываются, как в настоящем браузере. Маршрут добавлен последним — проверяется
   * первым; при включённой сети отдаёт запрос обычным мокам (fallback).
   */
  async function networkSwitch(page: Page, context: BrowserContext) {
    let offline = false
    await page.route(`**${API}/**`, (route) =>
      offline ? route.abort('internetdisconnected') : route.fallback(),
    )
    return async (value: boolean) => {
      offline = value
      await context.setOffline(value)
    }
  }

  test(
    'удаление операции: строка возвращается, тост «Нет связи», позже не уходит',
    { tag: '@a11y' },
    async ({ page, context }) => {
      await mockSignedIn(page)
      const api = await mockFeedApi(page, {
        transactions: [transaction({ date: '2026-11-23', comment: 'Кофе' })],
      })
      const setOffline = await networkSwitch(page, context)
      await page.goto('/transactions')
      await expect(page.getByText('Кофе')).toBeVisible()
      await fontsReady(page)

      await setOffline(true)
      await page.getByRole('button', { name: /^Действия с операцией/ }).click()
      await page.getByRole('menuitem', { name: t.feed.actions.delete }).click()

      await expect(toast(page, t.errors.network)).toBeVisible()
      await expect(page.getByText('Кофе')).toBeVisible()
      await expect(toast(page, t.feed.toasts.deleted)).toHaveCount(0)

      // Сеть вернулась — удаление не отправляется задним числом.
      await setOffline(false)
      await expect(banner(page)).toHaveCount(0)
      await page.waitForTimeout(500)
      expect(api.received.filter((r) => r.startsWith('DELETE'))).toEqual([])
    },
  )

  test(
    '«Выйти» без сети: ошибка, остаёмся в приложении',
    { tag: '@a11y' },
    async ({ page, context, isMobile }) => {
      let logoutRequests = 0
      await mockSignedIn(page)
      await page.route(`**${API}/auth/logout`, (route) => {
        logoutRequests += 1
        return route.fulfill({ status: 204 })
      })
      const setOffline = await networkSwitch(page, context)
      // На телефоне «Выйти» — на экране «Ещё», на desktop — в боковом меню.
      await page.goto(isMobile ? '/more' : '/')
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

      await setOffline(true)
      await page.getByRole('button', { name: t.auth.logout }).click()
      await expect(toast(page, t.errors.network)).toBeVisible()
      await expect(page).not.toHaveURL(/\/login/)

      // Сеть вернулась — выход не случается сам по себе.
      await setOffline(false)
      await expect(banner(page)).toHaveCount(0)
      await page.waitForTimeout(500)
      await expect(page).not.toHaveURL(/\/login/)
      expect(logoutRequests).toBe(0)
    },
  )
})
