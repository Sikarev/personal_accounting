import { type Page, type Route } from '@playwright/test'

import { pwaColors } from '../src/app/pwaColors.ts'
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
  mockSignedIn,
  mockSignedOut,
  problem,
  type Me,
} from './support.ts'

// «Настройки → Профиль» и подтверждение смены e-mail (/confirm-email).
// API подменяется через page.route: под `vite preview` бэкенда нет. Браузер в тестах —
// в поясе Europe/Moscow (playwright.config.ts).

type Handler = (route: Route) => Promise<void>

type ProfileApi = {
  me: Me
  /** Тела запросов по адресу и методу: `PATCH /me`, `POST /me/email`, … */
  bodies: Record<string, unknown[]>
  /** Ответ на следующий запрос (вместо успешного); снимается после использования. */
  fail: Partial<Record<'patch' | 'email' | 'password' | 'delete', Handler>>
}

async function mockProfileApi(page: Page, me: Me = meFixture()): Promise<ProfileApi> {
  const api: ProfileApi = { me, bodies: {}, fail: {} }
  await mockSignedIn(page, () => api.me)
  const record = (key: string, route: Route) => {
    ;(api.bodies[key] ??= []).push(route.request().postDataJSON())
  }
  const takeFail = (key: keyof ProfileApi['fail']) => {
    const handler = api.fail[key]
    delete api.fail[key]
    return handler
  }
  // Свой обработчик /me — после mockSignedIn: Playwright проверяет последние добавленные первыми.
  await page.route(`**${API}/me`, async (route) => {
    const method = route.request().method()
    if (method === 'PATCH') {
      record('PATCH /me', route)
      const fail = takeFail('patch')
      if (fail) return fail(route)
      const body = route.request().postDataJSON() as { name?: string; timezone?: string }
      api.me = {
        ...api.me,
        user: {
          ...api.me.user,
          ...(body.name !== undefined ? { name: body.name.trim() } : {}),
          ...(body.timezone !== undefined ? { timezone: body.timezone } : {}),
        },
      }
      return route.fulfill({ json: api.me })
    }
    if (method === 'DELETE') {
      record('DELETE /me', route)
      const fail = takeFail('delete')
      if (fail) return fail(route)
      return route.fulfill({ status: 204 })
    }
    return route.fallback()
  })
  await page.route(`**${API}/me/email`, async (route) => {
    record('POST /me/email', route)
    const fail = takeFail('email')
    if (fail) return fail(route)
    return route.fulfill({ status: 202 })
  })
  await page.route(`**${API}/me/password`, async (route) => {
    record('POST /me/password', route)
    const fail = takeFail('password')
    if (fail) return fail(route)
    return route.fulfill({ status: 204 })
  })
  return api
}

async function openProfile(page: Page) {
  await page.goto('/settings/profile')
  await expect(page.getByRole('heading', { level: 1, name: t.profile.title })).toBeVisible()
  await fontsReady(page)
}

const section = (page: Page, title: string) =>
  page.getByRole('region', { name: title, exact: true })

const fieldError = (text: string) => (page: Page) => page.getByText(text, { exact: true })

/** Семья из нескольких человек: `me` и ответ `GET /family/members` с ролями `owners`. */
async function familyOf(page: Page, owners: number, total: number): Promise<Me> {
  const me = meFixture()
  const items = Array.from({ length: total }, (_, i) => ({
    userId: i === 0 ? me.user.id : `01a1faf8-0000-7000-8000-00000000010${i}`,
    name: i === 0 ? me.user.name : `Участник ${i}`,
    email: i === 0 ? me.user.email : `member${i}@example.com`,
    role: i < owners ? 'owner' : 'member',
    joinedAt: '2026-11-01T10:00:00Z',
  }))
  await page.route(`**${API}/family/members`, (route) => route.fulfill({ json: { items } }))
  return { ...me, family: { ...me.family, memberCount: total } }
}

const invalid = (field: string, code: string) => ({
  errors: [{ field, code, message: 'x' }],
})

test.describe('профиль', () => {
  test('обычный: скриншот', { tag: '@visual' }, async ({ page }) => {
    await mockProfileApi(page)
    await openProfile(page)
    await expect(page).toHaveScreenshot('profile.png', { fullPage: true })
  })

  test('обычный: доступность', { tag: '@a11y' }, async ({ page }) => {
    await mockProfileApi(page)
    await openProfile(page)
    await expectNoAxeViolations(page)
    expect(await horizontalOverflow(page)).toBe(0)
  })

  test('пункт в меню настроек ведёт в профиль', { tag: '@a11y' }, async ({ page }) => {
    await mockProfileApi(page)
    await page.goto('/settings')
    await page.getByRole('link', { name: new RegExp(`^${t.profile.title}`) }).click()
    await expect(page).toHaveURL(/\/settings\/profile$/)
    await expect(page.getByRole('heading', { level: 1, name: t.profile.title })).toBeVisible()
  })

  test('неподтверждённый e-mail: скриншот', { tag: '@visual' }, async ({ page }) => {
    await mockProfileApi(page, meFixture({ emailVerified: false }))
    await openProfile(page)
    await expect(section(page, t.profile.email.title)).toHaveScreenshot('profile-unverified.png')
  })

  test(
    'неподтверждённый e-mail: доступность и «Отправить письмо ещё раз»',
    { tag: '@a11y' },
    async ({ page }) => {
      await mockProfileApi(page, meFixture({ emailVerified: false }))
      let resent = 0
      await page.route(`**${API}/auth/verify-email/resend`, (route) => {
        resent += 1
        return route.fulfill({ status: 204 })
      })
      await openProfile(page)
      await expectNoAxeViolations(page)
      const email = section(page, t.profile.email.title)
      await expect(email.getByText(t.profile.email.notVerified)).toBeVisible()
      await email.getByRole('button', { name: t.profile.email.resend }).click()
      await expect(page.getByText(t.auth.banner.resent('anna@example.com'))).toBeVisible()
      expect(resent).toBe(1)
    },
  )

  test('шрифт 200 %: скриншот', { tag: '@visual' }, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Проверяем на узком экране — там теснее всего')
    await mockProfileApi(page, meFixture({ emailVerified: false, timezone: 'Asia/Yekaterinburg' }))
    await openProfile(page)
    await enlargeFont(page)
    await expect(page).toHaveScreenshot('profile-font-200.png', { fullPage: true })
  })

  test('шрифт 200 %: нет горизонтального скролла', { tag: '@a11y' }, async ({ page }) => {
    await mockProfileApi(page, meFixture({ emailVerified: false, timezone: 'Asia/Yekaterinburg' }))
    await openProfile(page)
    const email = section(page, t.profile.email.title)
    await email.getByRole('button', { name: t.profile.email.change }).click()
    await enlargeFont(page)
    expect(await horizontalOverflow(page)).toBe(0)
  })
})

test.describe('профиль: имя и часовой пояс', () => {
  const nameField = (page: Page) => page.getByRole('textbox', { name: t.profile.data.name })
  const timezoneField = (page: Page) =>
    page.getByRole('combobox', { name: t.profile.data.timezone })

  test(
    'смена имени и пояса из списка с поиском: PATCH /me и кэш',
    { tag: '@a11y' },
    async ({ page }) => {
      const api = await mockProfileApi(page)
      await openProfile(page)
      await expect(timezoneField(page)).toHaveValue('Москва (UTC+3)')
      await nameField(page).fill('  Анна Петрова  ')
      await timezoneField(page).click()
      await timezoneField(page).fill('екатер')
      await page.getByRole('option', { name: 'Екатеринбург (UTC+5)' }).click()
      await expect(timezoneField(page)).toHaveValue('Екатеринбург (UTC+5)')
      await page.getByRole('button', { name: t.profile.data.submit }).click()
      await expect(page.getByText(t.profile.data.saved)).toBeVisible()
      expect(api.bodies['PATCH /me']).toEqual([
        { name: 'Анна Петрова', timezone: 'Asia/Yekaterinburg' },
      ])
      // Имя — как сохранил сервер; пояс браузера (Москва) теперь отличается от сохранённого —
      // появилась подсказка.
      await expect(nameField(page)).toHaveValue('Анна Петрова')
      await expect(
        page.getByText(t.profile.data.browserTimezone('Москва (UTC+3)'), { exact: true }),
      ).toBeVisible()
    },
  )

  test(
    'пояс браузера отличается от сохранённого — подсказка и «Выбрать этот пояс»',
    { tag: '@a11y' },
    async ({ page }) => {
      const api = await mockProfileApi(page, meFixture({ timezone: 'Asia/Yekaterinburg' }))
      await openProfile(page)
      await expect(timezoneField(page)).toHaveValue('Екатеринбург (UTC+5)')
      const hint = page.getByText(t.profile.data.browserTimezone('Москва (UTC+3)'))
      await expect(hint).toBeVisible()
      await page.getByRole('button', { name: t.profile.data.useBrowserTimezone }).click()
      await expect(timezoneField(page)).toHaveValue('Москва (UTC+3)')
      await expect(hint).toBeHidden()
      // Кнопка исчезла — фокус на следующем шаге, «Сохранить».
      await expect(page.getByRole('button', { name: t.profile.data.submit })).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(page.getByText(t.profile.data.saved)).toBeVisible()
      expect(api.bodies['PATCH /me']).toEqual([{ name: 'Анна', timezone: 'Europe/Moscow' }])
    },
  )

  test('пустое имя и ошибка сервера у поля', { tag: '@a11y' }, async ({ page }) => {
    const api = await mockProfileApi(page)
    await openProfile(page)
    await nameField(page).fill('   ')
    await page.getByRole('button', { name: t.profile.data.submit }).click()
    await expect(fieldError(t.profile.data.nameRequired)(page)).toBeVisible()
    await expect(nameField(page)).toBeFocused()
    expect(api.bodies['PATCH /me']).toBeUndefined()

    api.fail.patch = (route) =>
      problem(route, 422, 'validation_failed', invalid('name', 'invalid_format'))
    await nameField(page).fill('Анна')
    await page.getByRole('button', { name: t.profile.data.submit }).click()
    await expect(fieldError(t.profile.data.nameInvalid)(page)).toBeVisible()
  })
})

test.describe('профиль: синонимы часовых поясов', () => {
  // Сохранён Europe/Kyiv (из Firefox), браузер — Chrome в том же поясе: он знает только
  // Europe/Kiev и называет пояс так.
  test.use({ timezoneId: 'Europe/Kyiv' })
  const timezoneField = (page: Page) =>
    page.getByRole('combobox', { name: t.profile.data.timezone })

  test('нет подсказки и второго «Киева»; «Индия» находится', { tag: '@a11y' }, async ({ page }) => {
    await mockProfileApi(page, meFixture({ timezone: 'Europe/Kyiv' }))
    await openProfile(page)
    await expect(timezoneField(page)).toHaveValue(/^Киев \(UTC\+2\)$/)
    await expect(page.getByText(/Сейчас ваш браузер в поясе/)).toHaveCount(0)
    await timezoneField(page).click()
    await timezoneField(page).fill('киев')
    await expect(page.getByRole('option')).toHaveCount(1)
    await timezoneField(page).fill('индия')
    await expect(page.getByRole('option', { name: 'Индия (UTC+5:30)' })).toBeVisible()
  })
})

test.describe('профиль: тема', () => {
  test('выбранная тема применяется сразу и сохраняется после перезагрузки', async ({ page }) => {
    await mockProfileApi(page)
    await openProfile(page)
    const theme = section(page, t.profile.theme.title)
    await expect(theme.getByRole('radio', { name: t.profile.theme.auto })).toBeChecked()
    // Цвет строки состояния (theme-color) следует за выбранной темой, а не только за системной.
    const themeColors = () =>
      page
        .locator('meta[name="theme-color"]')
        .evaluateAll((metas) => metas.map((meta) => meta.getAttribute('content')))
    await expect.poll(themeColors).toEqual([pwaColors.light, pwaColors.dark])
    await theme.getByText(t.profile.theme.dark, { exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', 'dark')
    await expect.poll(themeColors).toEqual([pwaColors.dark, pwaColors.dark])
    await theme.getByText(t.profile.theme.light, { exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', 'light')
    await expect.poll(themeColors).toEqual([pwaColors.light, pwaColors.light])
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: t.profile.title })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', 'light')
    await expect(
      section(page, t.profile.theme.title).getByRole('radio', { name: t.profile.theme.light }),
    ).toBeChecked()
  })
})

test.describe('профиль: e-mail', () => {
  const email = (page: Page) => section(page, t.profile.email.title)
  const newEmail = (page: Page) =>
    email(page).getByRole('textbox', { name: t.profile.email.newEmail })
  const password = (page: Page) => email(page).getByLabel(t.profile.email.password, { exact: true })
  const submit = (page: Page) =>
    email(page).getByRole('button', { name: t.profile.email.submit }).click()

  async function openForm(page: Page) {
    await email(page).getByRole('button', { name: t.profile.email.change }).click()
    await expect(newEmail(page)).toBeFocused()
  }

  test('ошибки полей: скриншот', { tag: '@visual' }, async ({ page }) => {
    const api = await mockProfileApi(page)
    await openProfile(page)
    await openForm(page)
    await newEmail(page).fill('anna@example.com')
    await password(page).fill('неверный-пароль')
    api.fail.email = (route) =>
      problem(route, 422, 'validation_failed', invalid('password', 'invalid_password'))
    await submit(page)
    await expect(fieldError(t.errors.field.invalidPassword)(page)).toBeVisible()
    await page.mouse.click(1, 1)
    await expect(email(page)).toHaveScreenshot('profile-email-errors.png')
  })

  test(
    'ошибки: пустые поля, неверный пароль, тот же адрес, занятый адрес, лимит',
    { tag: '@a11y' },
    async ({ page }) => {
      const api = await mockProfileApi(page)
      await openProfile(page)
      await openForm(page)

      await submit(page)
      await expect(fieldError(t.profile.email.emailRequired)(page)).toBeVisible()
      await expect(fieldError(t.auth.validation.passwordRequired)(page)).toBeVisible()
      await expect(newEmail(page)).toBeFocused()
      expect(api.bodies['POST /me/email']).toBeUndefined()

      await newEmail(page).fill('anna@example.com')
      await password(page).fill('пароль-анны')
      api.fail.email = (route) =>
        problem(route, 422, 'validation_failed', invalid('password', 'invalid_password'))
      await submit(page)
      await expect(fieldError(t.errors.field.invalidPassword)(page)).toBeVisible()
      await expect(password(page)).toBeFocused()
      await expectNoAxeViolations(page)

      api.fail.email = (route) =>
        problem(route, 422, 'validation_failed', invalid('email', 'same_email'))
      await submit(page)
      await expect(fieldError(t.errors.field.sameEmail)(page)).toBeVisible()

      await newEmail(page).fill('boris@example.com')
      api.fail.email = (route) =>
        problem(route, 422, 'validation_failed', invalid('email', 'email_taken'))
      await submit(page)
      await expect(fieldError(t.errors.field.emailTaken)(page)).toBeVisible()

      api.fail.email = (route) => problem(route, 429, 'too_many_requests', { retryAfter: 600 })
      await submit(page)
      await expect(email(page).getByRole('alert')).toContainText(/через 10\sминут/)
      // Введённое не теряется.
      await expect(newEmail(page)).toHaveValue('boris@example.com')
      expect(api.bodies['POST /me/email']).toHaveLength(4)
    },
  )

  test('успех: «Письмо отправлено», адрес прежний', { tag: '@a11y' }, async ({ page }) => {
    const api = await mockProfileApi(page)
    await openProfile(page)
    await openForm(page)
    await newEmail(page).fill(' anna.new@example.com ')
    await password(page).fill('пароль-анны')
    await submit(page)
    const status = email(page).getByRole('status')
    await expect(status).toContainText(t.profile.email.sent('anna.new@example.com'))
    await expect(status).toBeFocused()
    await expect(email(page).getByText('anna@example.com', { exact: true })).toBeVisible()
    expect(api.bodies['POST /me/email']).toEqual([
      { email: 'anna.new@example.com', password: 'пароль-анны' },
    ])
    await expectNoAxeViolations(page)
  })

  test('смена пароля убирает плашку «Письмо отправлено»', async ({ page }) => {
    await mockProfileApi(page)
    await openProfile(page)
    await openForm(page)
    await newEmail(page).fill('anna.new@example.com')
    await password(page).fill('пароль-анны')
    await submit(page)
    await expect(email(page).getByRole('status')).toBeVisible()
    const pw = section(page, t.profile.password.title)
    await pw.getByRole('button', { name: t.profile.password.change }).click()
    await pw.getByLabel(t.profile.password.current, { exact: true }).fill('пароль-анны')
    await pw.getByLabel(t.profile.password.next, { exact: true }).fill('новый-пароль-1')
    await pw.getByRole('button', { name: t.profile.password.submit }).click()
    await expect(page.getByText(t.profile.password.changed)).toBeVisible()
    await expect(email(page).getByRole('status')).toHaveCount(0)
  })

  test('«Отмена» закрывает форму, фокус — на «Изменить e-mail»', async ({ page }) => {
    await mockProfileApi(page)
    await openProfile(page)
    await openForm(page)
    await email(page).getByRole('button', { name: t.profile.email.cancel }).click()
    await expect(email(page).getByRole('button', { name: t.profile.email.change })).toBeFocused()
  })
})

test.describe('профиль: пароль', () => {
  const block = (page: Page) => section(page, t.profile.password.title)
  const current = (page: Page) =>
    block(page).getByLabel(t.profile.password.current, { exact: true })
  const next = (page: Page) => block(page).getByLabel(t.profile.password.next, { exact: true })

  test('ошибки и успешная смена', { tag: '@a11y' }, async ({ page }) => {
    const api = await mockProfileApi(page)
    await openProfile(page)
    await block(page).getByRole('button', { name: t.profile.password.change }).click()
    await expect(current(page)).toBeFocused()
    await expect(current(page)).toHaveAttribute('autocomplete', 'current-password')
    await expect(next(page)).toHaveAttribute('autocomplete', 'new-password')

    await current(page).fill('старый')
    await next(page).fill('коротк')
    await block(page).getByRole('button', { name: t.profile.password.submit }).click()
    await expect(fieldError(t.auth.validation.passwordTooShort)(page)).toBeVisible()
    expect(api.bodies['POST /me/password']).toBeUndefined()

    await next(page).fill('новый-пароль-1')
    api.fail.password = (route) =>
      problem(route, 422, 'validation_failed', invalid('currentPassword', 'invalid_password'))
    await block(page).getByRole('button', { name: t.profile.password.submit }).click()
    await expect(fieldError(t.errors.field.invalidPassword)(page)).toBeVisible()
    await expect(current(page)).toBeFocused()
    await expectNoAxeViolations(page)

    await current(page).fill('старый-пароль')
    await block(page).getByRole('button', { name: t.profile.password.submit }).click()
    await expect(page.getByText(t.profile.password.changed)).toBeVisible()
    await expect(block(page).getByRole('button', { name: t.profile.password.change })).toBeFocused()
    expect(api.bodies['POST /me/password']).toEqual([
      { currentPassword: 'старый', newPassword: 'новый-пароль-1' },
      { currentPassword: 'старый-пароль', newPassword: 'новый-пароль-1' },
    ])
  })
})

test.describe('профиль: удаление аккаунта', () => {
  const dialog = (page: Page) => page.getByRole('dialog', { name: t.profile.delete.sheetTitle })

  async function openSheet(page: Page) {
    await section(page, t.profile.delete.title)
      .getByRole('button', { name: t.profile.delete.open })
      .click()
    await expect(dialog(page)).toBeVisible()
    await expect(dialog(page).getByLabel(t.profile.delete.password, { exact: true })).toBeFocused()
    await fontsReady(page)
  }

  test('окно: скриншот', { tag: '@visual' }, async ({ page }) => {
    await mockProfileApi(page)
    await openProfile(page)
    await openSheet(page)
    await expect(page).toHaveScreenshot('profile-delete-sheet.png')
  })

  test('окно: доступность; текст про семью', { tag: '@a11y' }, async ({ page }) => {
    await mockProfileApi(page, await familyOf(page, 2, 3))
    await openProfile(page)
    await expect(page.getByText(t.profile.delete.withFamily)).toBeVisible()
    await openSheet(page)
    await expectNoAxeViolations(page)
  })

  test('единственный владелец: скриншот блока', { tag: '@visual' }, async ({ page }) => {
    await mockProfileApi(page, await familyOf(page, 1, 3))
    await openProfile(page)
    const block = section(page, t.profile.delete.title)
    await expect(block.getByText(t.profile.delete.soleOwner)).toBeVisible()
    await expect(block).toHaveScreenshot('profile-delete-sole-owner.png')
  })

  test(
    'единственный владелец: объяснение сразу, кнопки удаления нет',
    { tag: '@a11y' },
    async ({ page }) => {
      await mockProfileApi(page, await familyOf(page, 1, 2))
      await openProfile(page)
      const block = section(page, t.profile.delete.title)
      await expect(block.getByText(t.profile.delete.soleOwner)).toBeVisible()
      await expect(block.getByRole('button', { name: t.profile.delete.open })).toHaveCount(0)
      await expectNoAxeViolations(page)
    },
  )

  test('участник семьи: список участников не запрашивается', async ({ page }) => {
    const me = meFixture()
    let requested = 0
    await page.route(`**${API}/family/members`, (route) => {
      requested += 1
      return route.fulfill({ json: { items: [] } })
    })
    await mockProfileApi(page, {
      ...me,
      family: { ...me.family, role: 'member', memberCount: 3 },
    })
    await openProfile(page)
    await expect(
      section(page, t.profile.delete.title).getByRole('button', { name: t.profile.delete.open }),
    ).toBeVisible()
    expect(requested).toBe(0)
  })

  test('409 владельца: скриншот', { tag: '@visual' }, async ({ page }) => {
    // Второй владелец был, но ушёл, пока открыт экран: сервер отвечает 409.
    const api = await mockProfileApi(page, await familyOf(page, 2, 3))
    await openProfile(page)
    await openSheet(page)
    api.fail.delete = (route) => problem(route, 409, 'owner_must_transfer')
    await dialog(page).getByLabel(t.profile.delete.password, { exact: true }).fill('пароль-анны')
    await dialog(page).getByRole('button', { name: t.profile.delete.submit }).click()
    await expect(dialog(page).getByRole('alert')).toContainText(t.errors.ownerMustTransfer)
    await expect(page).toHaveScreenshot('profile-delete-owner.png')
  })

  test(
    'неверный пароль у поля, 409 — понятный текст, 204 — на вход с тостом',
    { tag: '@a11y' },
    async ({ page }) => {
      const api = await mockProfileApi(page)
      await openProfile(page)
      await openSheet(page)
      const password = dialog(page).getByLabel(t.profile.delete.password, { exact: true })
      const submit = () =>
        dialog(page).getByRole('button', { name: t.profile.delete.submit }).click()

      await submit()
      await expect(fieldError(t.auth.validation.passwordRequired)(page)).toBeVisible()
      expect(api.bodies['DELETE /me']).toBeUndefined()

      await password.fill('неверный')
      api.fail.delete = (route) =>
        problem(route, 422, 'validation_failed', invalid('password', 'invalid_password'))
      await submit()
      await expect(fieldError(t.errors.field.invalidPassword)(page)).toBeVisible()

      await password.fill('пароль-анны')
      api.fail.delete = (route) => problem(route, 409, 'owner_must_transfer')
      await submit()
      await expect(dialog(page).getByRole('alert')).toContainText(t.errors.ownerMustTransfer)
      // Со ссылкой туда, где назначают владельца.
      await expect(
        dialog(page).getByRole('link', { name: t.profile.delete.toFamily }),
      ).toHaveAttribute('href', '/settings/family')
      await expectNoAxeViolations(page)

      // Удалён: сервер стёр cookie — дальше /me отвечает 401.
      await page.route(`**${API}/me`, (route) =>
        route.request().method() === 'GET' ? problem(route, 401, 'unauthorized') : route.fallback(),
      )
      await submit()
      await expect(page).toHaveURL(/\/login$/)
      await expect(page.getByText(t.profile.delete.deleted)).toBeVisible()
      await expect(page.getByRole('button', { name: t.auth.login.submit })).toBeVisible()
      expect(api.bodies['DELETE /me']).toEqual([
        { password: 'неверный' },
        { password: 'пароль-анны' },
        { password: 'пароль-анны' },
      ])
    },
  )
})

test.describe('подтверждение смены e-mail', () => {
  async function openConfirm(
    page: Page,
    answer: 'ok' | 'invalid' | 'taken',
    options: { signedIn?: boolean; url?: string } = {},
  ) {
    if (options.signedIn) await mockSignedIn(page)
    else await mockSignedOut(page)
    let calls = 0
    await page.route(`**${API}/auth/confirm-email`, (route) => {
      calls += 1
      if (answer === 'ok') return route.fulfill({ status: 204 })
      return problem(route, 422, 'validation_failed', {
        errors: [
          {
            field: 'token',
            code: answer === 'taken' ? 'email_taken' : 'invalid_token',
            message: 'x',
          },
        ],
      })
    })
    await page.goto(options.url ?? '/confirm-email#token=abc')
    const title = {
      ok: t.auth.confirmEmail.successTitle,
      invalid: t.auth.confirmEmail.invalidTitle,
      taken: t.auth.confirmEmail.takenTitle,
    }[answer]
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
    await fontsReady(page)
    return () => calls
  }

  test('успех: скриншот', { tag: '@visual' }, async ({ page }) => {
    await openConfirm(page, 'ok')
    await expect(page).toHaveScreenshot('confirm-email-success.png')
  })

  test(
    'успех: один запрос, токен убран из адреса, без входа — «Войти»',
    { tag: '@a11y' },
    async ({ page }) => {
      const calls = await openConfirm(page, 'ok')
      await expect(page).toHaveURL(/\/confirm-email$/)
      expect(calls()).toBe(1)
      await expect(page.getByRole('link', { name: t.auth.confirmEmail.toLogin })).toBeVisible()
      await expectNoAxeViolations(page)
    },
  )

  test('успех у вошедшего: /me перечитан, ссылка в профиль', { tag: '@a11y' }, async ({ page }) => {
    let confirmed = false
    await mockSignedIn(page, () =>
      meFixture({ email: confirmed ? 'anna.new@example.com' : 'anna@example.com' }),
    )
    await page.route(`**${API}/auth/confirm-email`, (route) => {
      confirmed = true
      return route.fulfill({ status: 204 })
    })
    await page.goto('/confirm-email#token=abc')
    await expect(
      page.getByRole('heading', { level: 1, name: t.auth.confirmEmail.successTitle }),
    ).toBeVisible()
    await page.getByRole('link', { name: t.auth.confirmEmail.toProfile }).click()
    await expect(
      section(page, t.profile.email.title).getByText('anna.new@example.com', { exact: true }),
    ).toBeVisible()
  })

  test('недействительная ссылка: скриншот', { tag: '@visual' }, async ({ page }) => {
    await openConfirm(page, 'invalid')
    await expect(page).toHaveScreenshot('confirm-email-invalid.png')
  })

  test('недействительная ссылка: доступность', { tag: '@a11y' }, async ({ page }) => {
    await openConfirm(page, 'invalid')
    await expectNoAxeViolations(page)
    // Токена в адресе нет и при ошибке: повтор берёт его из хранилища вкладки.
    await expect(page).toHaveURL(/\/confirm-email$/)
  })

  test('старая ссылка ?token= работает, токен убран из адреса', async ({ page }) => {
    const calls = await openConfirm(page, 'ok', { url: '/confirm-email?token=abc' })
    await expect(page).toHaveURL(/\/confirm-email$/)
    expect(calls()).toBe(1)
  })

  test('ошибка сети: повтор после перезагрузки — с тем же токеном', async ({ page }) => {
    await mockSignedOut(page)
    const bodies: unknown[] = []
    let fail = true
    await page.route(`**${API}/auth/confirm-email`, (route) => {
      bodies.push(route.request().postDataJSON())
      if (fail) return route.abort('failed')
      return route.fulfill({ status: 204 })
    })
    await page.goto('/confirm-email#token=abc')
    await expect(
      page.getByRole('heading', { level: 1, name: t.auth.confirmEmail.errorTitle }),
    ).toBeVisible()
    await expect(page).toHaveURL(/\/confirm-email$/)
    fail = false
    await page.reload()
    await expect(
      page.getByRole('heading', { level: 1, name: t.auth.confirmEmail.successTitle }),
    ).toBeVisible()
    expect(bodies).toEqual([{ token: 'abc' }, { token: 'abc' }])
  })

  test('адрес заняли, пока шло письмо', { tag: '@a11y' }, async ({ page }) => {
    await openConfirm(page, 'taken')
    await expect(page.getByText(t.auth.confirmEmail.takenDescription)).toBeVisible()
  })

  test('без токена — «недействительна», запроса нет', { tag: '@a11y' }, async ({ page }) => {
    await mockSignedOut(page)
    let calls = 0
    await page.route(`**${API}/auth/confirm-email`, (route) => {
      calls += 1
      return route.fulfill({ status: 204 })
    })
    await page.goto('/confirm-email')
    await expect(
      page.getByRole('heading', { level: 1, name: t.auth.confirmEmail.invalidTitle }),
    ).toBeVisible()
    expect(calls).toBe(0)
  })
})
