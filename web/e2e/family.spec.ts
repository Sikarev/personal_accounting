import { type Page } from '@playwright/test'

import { ru as t } from '../src/shared/i18n/ru.ts'
import {
  expect,
  test,
  enlargeFont,
  expectNoAxeViolations,
  fontsReady,
  horizontalOverflow,
  ivan,
  meAsMember,
  meFixture,
  mockFamilyApi,
  problem,
  type FamilyInvite,
  type FamilyMember,
} from './support.ts'

// «Настройки → Семья»: участники и роли, исключение, выход, приглашения.
// API подменяется `mockFamilyApi` (e2e/support.ts); браузер — в поясе Europe/Moscow.

const NOW = new Date('2026-12-04T12:00:00+03:00')

const petr: FamilyMember = {
  userId: '01a1faf8-0000-7000-8000-0000000000b2',
  name: 'Пётр',
  email: 'petr.very.long.address.for.wrapping@example.com',
  role: 'owner',
  joinedAt: '2026-10-01T10:00:00Z',
}

const invite: FamilyInvite = {
  id: '01a1faf8-0000-7000-8000-000000000150',
  createdBy: { id: meFixture().user.id, name: 'Анна' },
  createdAt: '2026-12-01T10:00:00Z',
  expiresAt: '2026-12-08T10:00:00Z',
}

async function openFamily(page: Page) {
  await page.clock.setFixedTime(NOW)
  await page.goto('/settings/family')
  await expect(page.getByRole('heading', { level: 1, name: t.family.title })).toBeVisible()
  await expect(memberRow(page, 'Анна')).toBeVisible()
  await fontsReady(page)
}

const section = (page: Page, title: string) =>
  page.getByRole('region', { name: title, exact: true })

const memberRow = (page: Page, name: string) =>
  section(page, t.family.members.title)
    .getByRole('listitem')
    // Подстрока: у своей строки после имени — « · вы».
    .filter({ hasText: name })

const menuOf = (page: Page, name: string) =>
  page.getByRole('button', { name: t.family.members.actions(name) })

const toast = (page: Page, text: string) =>
  page.locator('.mantine-Notification-root').filter({ hasText: text })

test.describe('семья: экран', () => {
  test('владелец: скриншот', { tag: '@visual' }, async ({ page }) => {
    await mockFamilyApi(page, { invites: [invite] })
    await openFamily(page)
    await expect(page.getByText(t.family.invites.createdBy('Анна'))).toBeVisible()
    await expect(page).toHaveScreenshot('family-owner.png', { fullPage: true })
  })

  test('владелец: доступность', { tag: '@a11y' }, async ({ page }) => {
    await mockFamilyApi(page, { invites: [invite] })
    await openFamily(page)
    await expect(page.getByText(t.family.invites.until('8 декабря'))).toBeVisible()
    await expectNoAxeViolations(page)
    expect(await horizontalOverflow(page)).toBe(0)
    // Своя строка — с пометкой «вы», без меню: себя не исключают, а владелец он один.
    await expect(memberRow(page, 'Анна')).toContainText(t.family.members.you)
    await expect(menuOf(page, 'Анна')).toHaveCount(0)
    await expect(memberRow(page, 'Иван')).toContainText(t.family.members.roles.member)
  })

  test('участник: скриншот', { tag: '@visual' }, async ({ page }) => {
    await mockFamilyApi(page, { members: [petr, meAsMember('member'), ivan] })
    await openFamily(page)
    await expect(page).toHaveScreenshot('family-member.png', { fullPage: true })
  })

  test('участник: без меню и приглашений, выйти можно', { tag: '@a11y' }, async ({ page }) => {
    await mockFamilyApi(page, { members: [petr, meAsMember('member'), ivan] })
    await openFamily(page)
    await expect(page.getByRole('button', { name: /^Действия с участником/ })).toHaveCount(0)
    await expect(section(page, t.family.invites.title)).toHaveCount(0)
    await expect(page.getByRole('button', { name: t.family.leave.open })).toBeVisible()
    await expectNoAxeViolations(page)
    expect(await horizontalOverflow(page)).toBe(0)
  })

  test('шрифт 200 %: скриншот', { tag: '@visual' }, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Проверяем на узком экране — там теснее всего')
    await mockFamilyApi(page, { members: [meAsMember(), petr, ivan], invites: [invite] })
    await openFamily(page)
    await enlargeFont(page)
    await expect(page).toHaveScreenshot('family-font-200.png', { fullPage: true })
  })

  test('шрифт 200 %: нет горизонтального скролла', { tag: '@a11y' }, async ({ page }) => {
    await mockFamilyApi(page, { members: [meAsMember(), petr, ivan], invites: [invite] })
    await openFamily(page)
    await enlargeFont(page)
    expect(await horizontalOverflow(page)).toBe(0)
  })

  test('пункт в меню настроек ведёт в «Семью»', { tag: '@a11y' }, async ({ page }) => {
    await mockFamilyApi(page)
    await page.goto('/settings')
    await page.getByRole('link', { name: new RegExp(`^${t.family.title}`) }).click()
    await expect(page).toHaveURL(/\/settings\/family$/)
    await expect(page.getByRole('heading', { level: 1, name: t.family.title })).toBeVisible()
  })

  test('один в семье: подсказка, блока выхода нет', { tag: '@a11y' }, async ({ page }) => {
    await mockFamilyApi(page, { members: [meAsMember()] })
    await openFamily(page)
    await expect(page.getByText(t.family.members.alone)).toBeVisible()
    await expect(section(page, t.family.leave.title)).toHaveCount(0)
    await expectNoAxeViolations(page)
  })

  test('единственный владелец: объяснение вместо выхода', { tag: '@a11y' }, async ({ page }) => {
    await mockFamilyApi(page)
    await openFamily(page)
    const leave = section(page, t.family.leave.title)
    await expect(leave.getByText(t.family.leave.soleOwner)).toBeVisible()
    await expect(leave.getByRole('button')).toHaveCount(0)
  })
})

test.describe('семья: роли и исключение', () => {
  test('смена роли: сразу, тост, тело запроса', { tag: '@a11y' }, async ({ page }) => {
    const api = await mockFamilyApi(page)
    await openFamily(page)
    await menuOf(page, 'Иван').click()
    await page.getByRole('menuitem', { name: t.family.members.makeOwner }).click()
    await expect(memberRow(page, 'Иван')).toContainText(t.family.members.roles.owner)
    await expect(toast(page, t.family.members.madeOwner('Иван'))).toBeVisible()
    expect(api.requests).toEqual([
      { method: 'PUT', path: `/family/members/${ivan.userId}/role`, body: { role: 'owner' } },
    ])
    // Теперь владельцев два — можно выйти и понизить себя.
    await expect(page.getByRole('button', { name: t.family.leave.open })).toBeVisible()
    await menuOf(page, 'Анна').click()
    await page.getByRole('menuitem', { name: t.family.members.makeMember }).click()
    await expect(toast(page, t.family.members.youMember)).toBeVisible()
    // Роль в /me перечиталась: блока приглашений у участника нет.
    await expect(section(page, t.family.invites.title)).toHaveCount(0)
  })

  test('смена роли: ошибка — откат и объяснение', { tag: '@a11y' }, async ({ page }) => {
    const api = await mockFamilyApi(page)
    api.fail.role = (route) => problem(route, 403, 'not_owner')
    await openFamily(page)
    await menuOf(page, 'Иван').click()
    await page.getByRole('menuitem', { name: t.family.members.makeOwner }).click()
    await expect(toast(page, `${t.family.members.roleFailed}. ${t.errors.notOwner}`)).toBeVisible()
    await expect(memberRow(page, 'Иван')).toContainText(t.family.members.roles.member)
  })

  test('нас понизил другой владелец (403): /me перечитан, меню пропали', async ({ page }) => {
    const api = await mockFamilyApi(page)
    api.fail.role = async (route) => {
      api.me = { ...api.me, family: { ...api.me.family, role: 'member' } }
      return problem(route, 403, 'not_owner')
    }
    await openFamily(page)
    await menuOf(page, 'Иван').click()
    await page.getByRole('menuitem', { name: t.family.members.makeOwner }).click()
    await expect(toast(page, `${t.family.members.roleFailed}. ${t.errors.notOwner}`)).toBeVisible()
    await expect(menuOf(page, 'Иван')).toHaveCount(0)
    await expect(section(page, t.family.invites.title)).toHaveCount(0)
  })

  test('исключение: окно, скриншот', { tag: ['@visual', '@a11y'] }, async ({ page }) => {
    await mockFamilyApi(page)
    await openFamily(page)
    await menuOf(page, 'Иван').click()
    await page.getByRole('menuitem', { name: t.family.members.remove }).click()
    const dialog = page.getByRole('dialog', { name: t.family.remove.title })
    await expect(dialog.getByText(t.family.remove.personal)).toBeVisible()
    await expect(dialog.getByText(t.family.remove.transfers)).toBeVisible()
    await expectNoAxeViolations(page)
    await expect(page).toHaveScreenshot('family-remove-sheet.png')
  })

  test('исключение: участник уходит, фокус на заголовке', { tag: '@a11y' }, async ({ page }) => {
    const api = await mockFamilyApi(page)
    await openFamily(page)
    await menuOf(page, 'Иван').click()
    await page.getByRole('menuitem', { name: t.family.members.remove }).click()
    const dialog = page.getByRole('dialog', { name: t.family.remove.title })
    await dialog.getByRole('button', { name: t.family.remove.submit }).click()
    await expect(dialog).toBeHidden()
    await expect(toast(page, t.family.remove.done('Иван'))).toBeVisible()
    await expect(memberRow(page, 'Иван')).toHaveCount(0)
    await expect(
      page.getByRole('heading', { level: 2, name: t.family.members.title }),
    ).toBeFocused()
    expect(api.requests).toEqual([
      { method: 'DELETE', path: `/family/members/${ivan.userId}`, body: null },
    ])
    // Остался один — блока выхода нет.
    await expect(section(page, t.family.leave.title)).toHaveCount(0)
  })

  test('исключение: участника уже нет (404)', { tag: '@a11y' }, async ({ page }) => {
    const api = await mockFamilyApi(page)
    api.fail.remove = (route) => problem(route, 404, 'not_found')
    await openFamily(page)
    await menuOf(page, 'Иван').click()
    await page.getByRole('menuitem', { name: t.family.members.remove }).click()
    const dialog = page.getByRole('dialog', { name: t.family.remove.title })
    await dialog.getByRole('button', { name: t.family.remove.submit }).click()
    await expect(dialog.getByRole('alert')).toHaveText(t.family.members.gone)
  })
})

test.describe('семья: выход', () => {
  const twoOwners = () => [meAsMember('owner'), { ...ivan, role: 'owner' as const }]

  async function openLeave(page: Page) {
    await page.getByRole('button', { name: t.family.leave.open }).click()
    return page.getByRole('dialog', { name: t.family.leave.sheetTitle })
  }

  test('окно выхода: скриншот', { tag: ['@visual', '@a11y'] }, async ({ page }) => {
    await mockFamilyApi(page, { members: twoOwners() })
    await openFamily(page)
    const dialog = await openLeave(page)
    await expect(dialog.getByText(t.family.leave.personal)).toBeVisible()
    await expect(dialog.getByRole('button', { name: t.family.leave.download })).toBeVisible()
    await expectNoAxeViolations(page)
    await expect(page).toHaveScreenshot('family-leave-sheet.png')
  })

  test(
    'выход: двойное нажатие — один запрос, главная, новый /me',
    { tag: '@a11y' },
    async ({ page }) => {
      const api = await mockFamilyApi(page, { members: twoOwners() })
      api.delay.leave = 600
      await openFamily(page)
      const dialog = await openLeave(page)
      const submit = dialog.getByRole('button', { name: t.family.leave.submit })
      await submit.dblclick()
      // Индикатор — своим значком и aria-busy, кнопка не теряет фокус.
      await expect(submit).toHaveAttribute('aria-busy', 'true')
      await expect(submit).toBeFocused()
      await expect(page).toHaveURL(/\/$/)
      await expect(toast(page, t.family.leave.done)).toBeVisible()
      expect(api.requests.filter((r) => r.path === '/family/leave')).toHaveLength(1)
    },
  )

  for (const [label, status, code] of [
    ['из другой вкладки (409 sole_member)', 409, 'sole_member'],
    ['одновременными запросами (404)', 404, 'not_found'],
  ] as const) {
    test(
      `выход уже состоялся ${label}: /me перечитан, главная`,
      { tag: '@a11y' },
      async ({ page }) => {
        const api = await mockFamilyApi(page, { members: twoOwners() })
        api.fail.leave = async (route) => {
          // Сервер уже считает пользователя в новой семье.
          api.me = {
            ...api.me,
            family: { ...api.me.family, id: 'other', role: 'owner', memberCount: 1 },
          }
          return problem(route, status, code)
        }
        await openFamily(page)
        const before = api.meRequests
        const dialog = await openLeave(page)
        await dialog.getByRole('button', { name: t.family.leave.submit }).click()
        await expect(page).toHaveURL(/\/$/)
        await expect(toast(page, t.family.leave.done)).toBeVisible()
        expect(api.meRequests).toBeGreaterThan(before)
      },
    )
  }

  test('выход: последний владелец (409) — объяснение', { tag: '@a11y' }, async ({ page }) => {
    const api = await mockFamilyApi(page, { members: twoOwners() })
    api.fail.leave = (route) => problem(route, 409, 'last_owner')
    await openFamily(page)
    const dialog = await openLeave(page)
    await dialog.getByRole('button', { name: t.family.leave.submit }).click()
    await expect(dialog.getByRole('alert')).toHaveText(t.family.leave.soleOwner)
    await expect(page).toHaveURL(/\/settings\/family$/)
  })
})

test.describe('семья: приглашения', () => {
  test(
    'создание: ссылка один раз, копирование, скриншот',
    { tag: ['@visual', '@a11y'] },
    async ({ page, context, browserName }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write'])
      const api = await mockFamilyApi(page)
      await openFamily(page)
      const block = section(page, t.family.invites.title)
      await block.getByRole('button', { name: t.family.invites.create }).click()
      const link = block.getByRole('textbox', { name: t.family.invites.linkLabel })
      await expect(link).toHaveValue('http://localhost:5173/invite#token=new-token-1')
      await expect(link).toBeFocused()
      await expect(block.getByText(t.family.invites.linkHint)).toBeVisible()
      // Новое приглашение — в списке действующих.
      await expect(block.getByText(t.family.invites.until('11 декабря'))).toBeVisible()
      await expectNoAxeViolations(page)
      await expect(block).toHaveScreenshot('family-invite-created.png')

      await block.getByRole('button', { name: t.family.invites.copy }).click()
      await expect(toast(page, t.family.invites.copied)).toBeVisible()
      if (browserName === 'chromium') {
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
          'http://localhost:5173/invite#token=new-token-1',
        )
      }
      expect(api.requests.map((r) => `${r.method} ${r.path}`)).toEqual(['POST /family/invites'])
    },
  )

  test('отзыв: сразу, тост, ссылка скрыта', { tag: '@a11y' }, async ({ page }) => {
    const api = await mockFamilyApi(page, { invites: [invite] })
    await openFamily(page)
    const block = section(page, t.family.invites.title)
    await block.getByRole('button', { name: t.family.invites.create }).click()
    await expect(block.getByRole('textbox', { name: t.family.invites.linkLabel })).toBeVisible()
    await block.getByRole('button', { name: t.family.invites.revokeLabel('11 декабря') }).click()
    await expect(toast(page, t.family.invites.revoked)).toBeVisible()
    await expect(block.getByRole('textbox', { name: t.family.invites.linkLabel })).toHaveCount(0)
    await expect(block.getByRole('button', { name: t.family.invites.create })).toBeFocused()
    await block.getByRole('button', { name: t.family.invites.revokeLabel('8 декабря') }).click()
    await expect(block.getByText(t.family.invites.none)).toBeVisible()
    expect(api.requests.filter((r) => r.method === 'DELETE').map((r) => r.path)).toEqual([
      '/family/invites/01a1faf8-0000-7000-8000-000000000101',
      `/family/invites/${invite.id}`,
    ])
  })

  test('отзыв: ошибка — приглашение возвращается', { tag: '@a11y' }, async ({ page }) => {
    const api = await mockFamilyApi(page, { invites: [invite] })
    api.fail.revoke = (route) => problem(route, 500, 'internal')
    await openFamily(page)
    const block = section(page, t.family.invites.title)
    await block.getByRole('button', { name: t.family.invites.revokeLabel('8 декабря') }).click()
    await expect(toast(page, t.family.invites.revokeFailed)).toBeVisible()
    await expect(block.getByText(t.family.invites.until('8 декабря'))).toBeVisible()
  })

  test('неподтверждённый e-mail: скриншот', { tag: ['@visual', '@a11y'] }, async ({ page }) => {
    await mockFamilyApi(page, { me: meFixture({ emailVerified: false }) })
    await openFamily(page)
    const block = section(page, t.family.invites.title)
    await expect(block.getByText(t.family.invites.unverifiedTitle)).toBeVisible()
    await expect(block.getByRole('button', { name: t.family.invites.create })).toHaveCount(0)
    await expectNoAxeViolations(page)
    await expect(block).toHaveScreenshot('family-unverified.png')
  })

  test('неподтверждённый e-mail: письмо ещё раз', { tag: '@a11y' }, async ({ page }) => {
    await mockFamilyApi(page, { me: meFixture({ emailVerified: false }) })
    let resent = 0
    await page.route('**/api/v1/auth/verify-email/resend', (route) => {
      resent += 1
      return route.fulfill({ status: 202 })
    })
    await openFamily(page)
    await page.getByRole('button', { name: t.family.invites.resend }).click()
    await expect(toast(page, t.auth.banner.resent('anna@example.com'))).toBeVisible()
    expect(resent).toBe(1)
  })

  test('сервер: e-mail не подтверждён (403) — то же объяснение', async ({ page }) => {
    const api = await mockFamilyApi(page)
    api.fail.createInvite = (route) => problem(route, 403, 'email_not_verified')
    await openFamily(page)
    const block = section(page, t.family.invites.title)
    await block.getByRole('button', { name: t.family.invites.create }).click()
    await expect(block.getByText(t.family.invites.unverifiedTitle)).toBeVisible()
  })

  test('лимиты: 20 действующих и 429', { tag: '@a11y' }, async ({ page }) => {
    const api = await mockFamilyApi(page)
    api.fail.createInvite = (route) => problem(route, 409, 'too_many_invites')
    await openFamily(page)
    const block = section(page, t.family.invites.title)
    const create = block.getByRole('button', { name: t.family.invites.create })
    await create.click()
    await expect(block.getByRole('alert')).toHaveText(t.errors.tooManyInvites)
    api.fail.createInvite = (route) => problem(route, 429, 'too_many_requests', { retryAfter: 120 })
    await create.click()
    await expect(block.getByRole('alert')).toHaveText(t.errors.tooManyRequests('2 минуты'))
  })
})
