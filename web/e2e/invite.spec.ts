import { expect, test, type Page } from '@playwright/test'

import { ru as t } from '../src/shared/i18n/ru.ts'
import {
  enlargeFont,
  expectNoAxeViolations,
  fontsReady,
  horizontalOverflow,
  INVITE_TOKEN,
  meAsMember,
  meFixture,
  mockFamilyApi,
  problem,
} from './support.ts'

// Экран ссылки-приглашения (/invite?token=…), регистрация и вход по приглашению.

const NOW = new Date('2026-12-04T12:00:00+03:00')
const INVITE_URL = `/invite?token=${INVITE_TOKEN}`

const invalidToken = { errors: [{ field: 'token', code: 'invalid_token', message: 'x' }] }

async function openInvite(page: Page, url = INVITE_URL) {
  await page.clock.setFixedTime(NOW)
  await page.goto(url)
  await fontsReady(page)
}

const inviteTitle = (page: Page) =>
  page.getByRole('heading', { level: 1, name: t.invite.title('Семья') })

const toast = (page: Page, text: string) =>
  page.locator('.mantine-Notification-root').filter({ hasText: text })

/** Вошедший пользователь — один в своей семье (может принять приглашение). */
const alone = () => ({ members: [meAsMember()] })

test.describe('приглашение: экран', () => {
  test('гость: скриншот', { tag: '@visual' }, async ({ page }) => {
    await mockFamilyApi(page, { signedIn: false })
    await openInvite(page)
    await expect(inviteTitle(page)).toBeVisible()
    await expect(page).toHaveScreenshot('invite-guest.png', { fullPage: true })
  })

  test('гость: доступность и текст', { tag: '@a11y' }, async ({ page }) => {
    const api = await mockFamilyApi(page, { signedIn: false })
    await openInvite(page)
    await expect(inviteTitle(page)).toBeVisible()
    await expect(
      page.getByText(`${t.invite.invitedBy('Анна')} ${t.invite.until('11 декабря')}`),
    ).toBeVisible()
    // Токен — в теле запроса, а не в адресе.
    expect(api.requests).toEqual([
      { method: 'POST', path: '/invites/preview', body: { token: INVITE_TOKEN } },
    ])
    await expectNoAxeViolations(page)
    expect(await horizontalOverflow(page)).toBe(0)
  })

  test('гость, шрифт 200 %: скриншот', { tag: '@visual' }, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Проверяем на узком экране — там теснее всего')
    await mockFamilyApi(page, { signedIn: false })
    await openInvite(page)
    await expect(inviteTitle(page)).toBeVisible()
    await enlargeFont(page)
    await expect(page).toHaveScreenshot('invite-font-200.png', { fullPage: true })
    expect(await horizontalOverflow(page)).toBe(0)
  })

  test('вошедший: скриншот', { tag: '@visual' }, async ({ page }) => {
    await mockFamilyApi(page, alone())
    await openInvite(page)
    await expect(page.getByRole('button', { name: t.invite.accept })).toBeVisible()
    await expect(page).toHaveScreenshot('invite-signed-in.png', { fullPage: true })
  })

  test('вошедший: доступность', { tag: '@a11y' }, async ({ page }) => {
    await mockFamilyApi(page, alone())
    await openInvite(page)
    await expect(page.getByText(t.invite.signedInAs('Анна', 'anna@example.com'))).toBeVisible()
    await expectNoAxeViolations(page)
    expect(await horizontalOverflow(page)).toBe(0)
  })

  test('недействительная ссылка: скриншот', { tag: ['@visual', '@a11y'] }, async ({ page }) => {
    const api = await mockFamilyApi(page, { signedIn: false })
    api.fail.preview = (route) => problem(route, 422, 'validation_failed', invalidToken)
    await openInvite(page)
    await expect(page.getByRole('heading', { level: 1, name: t.invite.invalidTitle })).toBeVisible()
    await expect(page.getByText(t.invite.invalidDescription)).toBeVisible()
    await expectNoAxeViolations(page)
    await expect(page).toHaveScreenshot('invite-invalid.png', { fullPage: true })
  })

  test('без токена — недействительна, запроса нет', { tag: '@a11y' }, async ({ page }) => {
    const api = await mockFamilyApi(page, { signedIn: false })
    await openInvite(page, '/invite')
    await expect(page.getByRole('heading', { level: 1, name: t.invite.invalidTitle })).toBeVisible()
    expect(api.requests).toEqual([])
  })

  test('ошибка сети при просмотре — «Повторить»', { tag: '@a11y' }, async ({ page }) => {
    const api = await mockFamilyApi(page, { signedIn: false })
    api.fail.preview = (route) => route.abort('failed')
    await openInvite(page)
    await expect(page.getByRole('heading', { level: 1, name: t.invite.errorTitle })).toBeVisible()
    await page.getByRole('button', { name: t.errors.retry }).click()
    await expect(inviteTitle(page)).toBeVisible()
  })
})

test.describe('приглашение: гость', () => {
  test('регистрация по приглашению: токен в теле, сразу в семье', async ({ page }) => {
    const api = await mockFamilyApi(page, { signedIn: false })
    await openInvite(page)
    await page.getByRole('link', { name: t.invite.register }).click()
    await expect(page).toHaveURL(/\/register\?invite=/)
    await expect(page.getByText(t.invite.registerNote)).toBeVisible()
    // Переключение «Вход / Регистрация» токен не теряет.
    await page.getByRole('link', { name: t.auth.login.tab }).click()
    await expect(page.getByText(t.invite.loginNote)).toBeVisible()
    await page.getByRole('link', { name: t.auth.register.tab }).click()
    await expect(page.getByText(t.invite.registerNote)).toBeVisible()

    await page.getByRole('textbox', { name: t.auth.fields.name }).fill('Иван')
    await page.getByRole('textbox', { name: t.auth.fields.email }).fill('ivan@example.com')
    await page.getByLabel(t.auth.fields.password, { exact: true }).fill('correct-horse')
    await page.getByRole('checkbox').check()
    await page.getByRole('button', { name: t.auth.register.submit }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(toast(page, t.invite.joined('Семья'))).toBeVisible()
    const register = api.requests.find((r) => r.path === '/auth/register')
    expect(register?.body).toMatchObject({
      name: 'Иван',
      email: 'ivan@example.com',
      acceptTerms: true,
      inviteToken: INVITE_TOKEN,
    })
  })

  test('регистрация: приглашение недействительно', { tag: '@a11y' }, async ({ page }) => {
    const api = await mockFamilyApi(page, { signedIn: false })
    api.fail.register = (route) =>
      problem(route, 422, 'validation_failed', {
        errors: [{ field: 'inviteToken', code: 'invalid_token', message: 'x' }],
      })
    await openInvite(page)
    await page.getByRole('link', { name: t.invite.register }).click()
    await page.getByRole('textbox', { name: t.auth.fields.name }).fill('Иван')
    await page.getByRole('textbox', { name: t.auth.fields.email }).fill('ivan@example.com')
    await page.getByLabel(t.auth.fields.password, { exact: true }).fill('correct-horse')
    await page.getByRole('checkbox').check()
    await page.getByRole('button', { name: t.auth.register.submit }).click()
    await expect(page.getByRole('alert')).toContainText(t.invite.invalidOnRegister)
    // Без приглашения — та же форма, введённое на месте.
    await page.getByRole('link', { name: t.invite.registerWithout }).click()
    await expect(page).toHaveURL(/\/register$/)
    // Сообщение о приглашении снято, фокус — в первом поле, введённое на месте.
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(page.getByText(t.invite.registerNote)).toHaveCount(0)
    const name = page.getByRole('textbox', { name: t.auth.fields.name })
    await expect(name).toBeFocused()
    await expect(name).toHaveValue('Иван')
    await expectNoAxeViolations(page)
  })

  test('вход — и обратно к приглашению', async ({ page }) => {
    const api = await mockFamilyApi(page, { signedIn: false, members: [meAsMember()] })
    await openInvite(page)
    await page.getByRole('link', { name: t.invite.haveAccount }).click()
    await expect(page).toHaveURL(/\/login\?/)
    await page.getByRole('textbox', { name: t.auth.fields.email }).fill('anna@example.com')
    await page.getByLabel(t.auth.fields.password, { exact: true }).fill('correct-horse')
    await page.getByRole('button', { name: t.auth.login.submit }).click()
    await expect(page).toHaveURL(new RegExp(`/invite\\?token=${INVITE_TOKEN}$`))
    await expect(page.getByRole('button', { name: t.invite.accept })).toBeVisible()
    // Вход — обычный, без токена.
    expect(api.requests.find((r) => r.path === '/auth/login')?.body).toEqual({
      email: 'anna@example.com',
      password: 'correct-horse',
    })
  })
})

test.describe('приглашение: вошедший', () => {
  test('вступление: главная, тост, токен ушёл из адреса', async ({ page }) => {
    const api = await mockFamilyApi(page, alone())
    await openInvite(page)
    await page.getByRole('button', { name: t.invite.accept }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(toast(page, t.invite.joined('Семья'))).toBeVisible()
    expect(api.requests.find((r) => r.path === '/invites/accept')?.body).toEqual({
      token: INVITE_TOKEN,
    })
    // «Назад» не возвращает на ссылку с одноразовым токеном.
    await page.goBack()
    await expect(page).not.toHaveURL(/token=/)
  })

  test('уже в этой семье', { tag: '@a11y' }, async ({ page }) => {
    const api = await mockFamilyApi(page, alone())
    api.fail.accept = (route) => problem(route, 409, 'already_member')
    await openInvite(page)
    await page.getByRole('button', { name: t.invite.accept }).click()
    await expect(
      page.getByRole('heading', { level: 1, name: t.invite.alreadyMemberTitle }),
    ).toBeVisible()
    await expectNoAxeViolations(page)
    await page.getByRole('link', { name: t.invite.toHome }).click()
    await expect(page).toHaveURL(/\/$/)
  })

  test('в своей семье не один — сначала выйти', { tag: '@a11y' }, async ({ page }) => {
    const api = await mockFamilyApi(page)
    api.fail.accept = (route) => problem(route, 409, 'not_sole_member')
    await openInvite(page)
    await page.getByRole('button', { name: t.invite.accept }).click()
    await expect(
      page.getByRole('heading', { level: 1, name: t.invite.notSoleMemberTitle }),
    ).toBeVisible()
    await expectNoAxeViolations(page)
    await page.getByRole('link', { name: t.invite.toFamily }).click()
    await expect(page).toHaveURL(/\/settings\/family$/)
  })

  test('приглашение успели отозвать — недействительно', async ({ page }) => {
    const api = await mockFamilyApi(page, alone())
    api.fail.accept = (route) => problem(route, 422, 'validation_failed', invalidToken)
    await openInvite(page)
    await page.getByRole('button', { name: t.invite.accept }).click()
    await expect(page.getByRole('heading', { level: 1, name: t.invite.invalidTitle })).toBeVisible()
  })

  test('ошибка сервера — текст, можно повторить', async ({ page }) => {
    const api = await mockFamilyApi(page, alone())
    api.fail.accept = (route) => problem(route, 500, 'internal')
    await openInvite(page)
    const accept = page.getByRole('button', { name: t.invite.accept })
    await accept.click()
    await expect(page.getByRole('alert')).toHaveText(t.errors.server)
    await accept.click()
    await expect(page).toHaveURL(/\/$/)
  })

  test('в семье есть данные: окно, скриншот', { tag: ['@visual', '@a11y'] }, async ({ page }) => {
    const api = await mockFamilyApi(page, alone())
    api.fail.accept = (route) => problem(route, 409, 'family_has_data')
    await openInvite(page)
    await page.getByRole('button', { name: t.invite.accept }).click()
    const dialog = page.getByRole('dialog', { name: t.invite.dataTitle })
    await expect(dialog.getByText(t.invite.dataText)).toBeVisible()
    await expect(dialog.getByRole('button', { name: t.invite.download })).toBeVisible()
    await expectNoAxeViolations(page)
    await expect(page).toHaveScreenshot('invite-data-sheet.png')
  })

  test('в семье есть данные: подтверждение — повтор с confirmDataLoss', async ({ page }) => {
    const api = await mockFamilyApi(page, alone())
    api.fail.accept = (route) => problem(route, 409, 'family_has_data')
    await openInvite(page)
    await page.getByRole('button', { name: t.invite.accept }).click()
    const dialog = page.getByRole('dialog', { name: t.invite.dataTitle })
    await dialog.getByRole('button', { name: t.invite.confirm }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(toast(page, t.invite.joined('Семья'))).toBeVisible()
    expect(api.requests.filter((r) => r.path === '/invites/accept').map((r) => r.body)).toEqual([
      { token: INVITE_TOKEN },
      { token: INVITE_TOKEN, confirmDataLoss: true },
    ])
  })
})

test('вошедший по /register?invite= — к приглашению', async ({ page }) => {
  await mockFamilyApi(page, { me: meFixture(), members: [meAsMember()] })
  await page.clock.setFixedTime(NOW)
  await page.goto(`/register?invite=${INVITE_TOKEN}&next=${encodeURIComponent(INVITE_URL)}`)
  await expect(page).toHaveURL(new RegExp(`/invite\\?token=${INVITE_TOKEN}$`))
  await expect(page.getByRole('button', { name: t.invite.accept })).toBeVisible()
})
