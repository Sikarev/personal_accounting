import { expect, test, type Page } from '@playwright/test'

import { ru as t } from '../src/shared/i18n/ru.ts'
import {
  API,
  enlargeFont,
  existingAccount,
  expectNoAxeViolations,
  fontsReady,
  horizontalOverflow,
  mockSignedIn,
  mockSignedOut,
  mockTransactionsApi,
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

      const before = accountRequests
      await context.setOffline(false)
      await expect(banner(page)).toHaveCount(0)
      // Сеть вернулась — показанные данные перечитываются, хотя ещё «свежие» по staleTime.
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
