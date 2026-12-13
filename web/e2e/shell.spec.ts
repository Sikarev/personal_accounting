import { type Page } from '@playwright/test'

// Тексты берём из словаря: тест не ломается от правки формулировки.
import { ru as t } from '../src/shared/i18n/ru.ts'
import {
  expect,
  test,
  enlargeFont,
  expectNoAxeViolations,
  fontsReady,
  horizontalOverflow,
  mockSignedIn,
  mockTransactionsApi,
} from './support.ts'

// Оболочка приложения: главная, экран «Ещё». Быстрый ввод — в quick-add.spec.ts.
// Проекты (mobile/desktop × light/dark) заданы в playwright.config.ts.

// Оболочка — только для вошедшего пользователя: подменяем /me (e-mail подтверждён,
// плашки нет — она проверяется в auth.spec.ts).
test.beforeEach(async ({ page }) => {
  await mockSignedIn(page)
})

async function openPage(page: Page, path: string) {
  await page.goto(path)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  // Скриншот до загрузки Inter дал бы системный шрифт и нестабильный эталон.
  await fontsReady(page)
}

/** Кнопка добавления операции из навигации: «+» на mobile, кнопка в боковом меню на desktop. */
function addButton(page: Page) {
  return page
    .getByRole('navigation', { name: t.nav.label })
    .getByRole('button', { name: t.nav.addTransaction })
}

async function openQuickAdd(page: Page) {
  await addButton(page).click()
  const dialog = page.getByRole('dialog', { name: t.quickAdd.title })
  await expect(dialog.getByRole('textbox', { name: t.transactions.amount })).toBeFocused()
  return dialog
}

// Скриншоты главной во всех состояниях — в home.spec.ts.
test.describe('главная', () => {
  test('доступность', { tag: '@a11y' }, async ({ page }) => {
    await openPage(page, '/')
    await expectNoAxeViolations(page)
  })

  test('нет горизонтального скролла', { tag: '@a11y' }, async ({ page }) => {
    await openPage(page, '/')
    expect(await horizontalOverflow(page)).toBe(0)
  })

  test(
    'навигация показывает нужный вариант под ширину',
    { tag: '@a11y' },
    async ({ page, isMobile }) => {
      await openPage(page, '/')
      const nav = page.getByRole('navigation', { name: t.nav.label })
      // В каждой ширине ровно одна видимая основная навигация.
      await expect(nav).toHaveCount(1)
      if (isMobile) {
        await expect(nav.getByRole('link', { name: t.nav.more })).toBeVisible()
        await expect(nav.getByRole('link', { name: t.nav.accounts })).toHaveCount(0)
      } else {
        await expect(nav.getByRole('link', { name: t.nav.accounts })).toBeVisible()
        await expect(nav.getByRole('link', { name: t.nav.more })).toHaveCount(0)
      }
      await expect(nav.getByRole('link', { name: t.nav.home })).toHaveAttribute(
        'aria-current',
        'page',
      )
    },
  )
})

test.describe('mobile: нижняя панель и экран «Ещё»', () => {
  test.skip(({ isMobile }) => !isMobile, 'Нижняя панель и «Ещё» есть только на mobile')

  async function openMore(page: Page) {
    await openPage(page, '/')
    await page
      .getByRole('navigation', { name: t.nav.label })
      .getByRole('link', { name: t.nav.more })
      .click()
    await expect(page.getByRole('heading', { level: 1, name: t.nav.more })).toBeVisible()
  }

  test('скриншот', { tag: '@visual' }, async ({ page }) => {
    await openMore(page)
    await expect(page).toHaveScreenshot('more.png')
  })

  test('доступность и ссылки на разделы', { tag: '@a11y' }, async ({ page }) => {
    await openMore(page)
    await expectNoAxeViolations(page)

    const main = page.getByRole('main')
    await main.getByRole('link', { name: new RegExp(t.nav.accounts) }).click()
    await expect(page.getByRole('heading', { level: 1, name: t.nav.accounts })).toBeVisible()
    // Пока открыт раздел из «Ещё», в панели подсвечен пункт «Ещё».
    await expect(
      page.getByRole('navigation', { name: t.nav.label }).getByRole('link', { name: t.nav.more }),
    ).toHaveAttribute('aria-current', 'page')
  })

  test('скриншот с фокусом на пункте списка', { tag: '@visual' }, async ({ page }) => {
    await openPage(page, '/more')
    // Первый Tab — на первую ссылку списка: кольцо фокуса не должно обрезаться краем карточки.
    await page.keyboard.press('Tab')
    await expect(page.getByRole('main').getByRole('link').first()).toBeFocused()
    await expect(page).toHaveScreenshot('more-focus.png')
  })

  for (const path of ['/', '/more']) {
    test(
      `шрифт 200 %: нет горизонтального скролла (${path})`,
      { tag: '@a11y' },
      async ({ page }) => {
        await openPage(page, path)
        await enlargeFont(page)
        expect(await horizontalOverflow(page)).toBe(0)
        // Нижняя панель целиком в пределах экрана.
        const box = await page.getByRole('navigation', { name: t.nav.label }).boundingBox()
        expect(box!.x).toBeGreaterThanOrEqual(0)
        expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width)
      },
    )
  }

  // Шрифт 200 % (техдолг №8): подписи панели скрыты визуально (иконки остаются), но они —
  // доступные имена ссылок; панель ниже обычной в rem и не съедает экран.
  test(
    'шрифт 200 %: панель из иконок, имена ссылок на месте',
    { tag: '@a11y' },
    async ({ page }) => {
      await openPage(page, '/')
      await enlargeFont(page)
      const nav = page.getByRole('navigation', { name: t.nav.label })
      for (const name of [t.nav.home, t.nav.transactions, t.nav.reports, t.nav.more]) {
        await expect(nav.getByRole('link', { name })).toBeVisible()
      }
      // Подпись скрыта визуально (1 px с обрезкой), а не display: none.
      expect((await nav.getByText(t.nav.home).boundingBox())!.width).toBeLessThanOrEqual(1)
      // Мерим футер AppShell, а не nav: высоту футера и отступ main под ним Mantine считает
      // по своим переменным — они должны уменьшиться вместе с панелью.
      const footer = page.locator('[data-app-bottom-nav]')
      const footerBox = (await footer.boundingBox())!
      const navBox = (await nav.boundingBox())!
      expect(footerBox.height).toBeLessThanOrEqual(page.viewportSize()!.height / 6)
      expect(Math.abs(footerBox.height - navBox.height)).toBeLessThanOrEqual(1)
      const mainPadding = await page
        .getByRole('main')
        .evaluate((el) => parseFloat(getComputedStyle(el).paddingBottom))
      expect(mainPadding).toBeGreaterThanOrEqual(footerBox.height)
      expect(mainPadding).toBeLessThanOrEqual(footerBox.height + 40)
      for (const target of [...(await nav.getByRole('link').all()), nav.getByRole('button')]) {
        const b = (await target.boundingBox())!
        expect(b.width).toBeGreaterThanOrEqual(44)
        expect(b.height).toBeGreaterThanOrEqual(44)
      }
    },
  )

  // Между порогами режима (global.css) подписи панели видны целиком, без «Оп…»;
  // скрываются только при очень крупном шрифте. Частые ширины Android и iPhone.
  for (const [width, percent, labels] of [
    [360, 115, true],
    [375, 125, true],
    [412, 130, true],
    [375, 150, true],
    [375, 200, false],
  ] as const) {
    test(
      `${width} px, шрифт ${percent} %: подписи панели ${labels ? 'целиком' : 'скрыты'}`,
      { tag: '@a11y' },
      async ({ page }) => {
        await page.setViewportSize({ width, height: 800 })
        await openPage(page, '/')
        await enlargeFont(page, percent)
        const nav = page.getByRole('navigation', { name: t.nav.label })
        for (const name of [t.nav.home, t.nav.transactions, t.nav.reports, t.nav.more]) {
          const label = nav.getByRole('link', { name }).getByText(name)
          const size = await label.evaluate((el) => ({
            scroll: el.scrollWidth,
            client: el.clientWidth,
            width: el.getBoundingClientRect().width,
          }))
          if (labels) {
            expect(size.scroll, name).toBeLessThanOrEqual(size.client)
          } else {
            expect(size.width, name).toBeLessThanOrEqual(1)
          }
        }
        expect(await horizontalOverflow(page)).toBe(0)
      },
    )
  }

  for (const [path, name] of [
    ['/more', 'more-font-200.png'],
    ['/settings', 'settings-font-200.png'],
  ] as const) {
    test(`шрифт 200 %: скриншот ${path}`, { tag: '@visual' }, async ({ page }) => {
      await openPage(page, path)
      await enlargeFont(page)
      await expect(page).toHaveScreenshot(name)
    })
  }

  test(
    'поворот телефона с открытым быстрым вводом: раскладка мобильная, содержимое не пересоздаётся',
    // Ориентация — WCAG 1.3.4; тест от ОС не зависит, поэтому идёт в CI вместе с a11y.
    { tag: '@a11y' },
    async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await openPage(page, '/')
      await mockTransactionsApi(page)
      const dialog = await openQuickAdd(page)
      const amount = dialog.getByRole('textbox', { name: t.transactions.amount })
      await amount.fill('590')
      // Метка на DOM-узле: если содержимое пересоздастся, новый узел её не получит.
      await amount.evaluate((el) => {
        ;(el as HTMLElement & { marker?: string }).marker = 'kept'
      })

      await page.setViewportSize({ width: 844, height: 390 })

      await expect(dialog).toBeVisible()
      await expect(page.locator('.mantine-Drawer-content')).toBeVisible()
      expect(await amount.evaluate((el) => (el as HTMLElement & { marker?: string }).marker)).toBe(
        'kept',
      )
      await expect(amount).toHaveValue('590')

      // После закрытия — нижняя панель, а не боковое меню: телефон в альбомной ориентации.
      await page.keyboard.press('Escape')
      await expect(dialog).toBeHidden()
      const nav = page.getByRole('navigation', { name: t.nav.label })
      await expect(nav).toHaveCount(1)
      await expect(nav.getByRole('link', { name: t.nav.more })).toBeVisible()
      await expect(nav.getByRole('link', { name: t.nav.accounts })).toHaveCount(0)
    },
  )

  // Регресс: Mantine сам прибавляет safe-area к высоте футера; вместе с нашей высотой отступ
  // получался двойным, и в установленном приложении (PWA) панель висела над краем экрана.
  // Во вкладке браузера safe-area снизу — 0, поэтому отступ задаём эмуляцией (только Chromium).
  for (const percent of [100, 200]) {
    test(
      `полоска «домой»: отступ под нижней панелью учтён один раз, шрифт ${percent} %`,
      { tag: '@a11y' },
      async ({ page }) => {
        const inset = 34
        const cdp = await page.context().newCDPSession(page)
        await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: inset } })
        await openPage(page, '/')
        await enlargeFont(page, percent)

        const gaps = await page.evaluate(() => {
          const footer = document.querySelector('[data-app-bottom-nav]')!
          const nav = footer.querySelector('nav')!
          const main = document.querySelector('main')!
          const style = getComputedStyle(main)
          return {
            footerToScreen: window.innerHeight - footer.getBoundingClientRect().bottom,
            navToScreen: window.innerHeight - nav.getBoundingClientRect().bottom,
            // Отступ контента под панелью: её высота + обычное поле страницы.
            mainToFooter:
              parseFloat(style.paddingBottom) -
              parseFloat(style.paddingLeft) -
              footer.getBoundingClientRect().height,
          }
        })
        expect(gaps.footerToScreen).toBeCloseTo(0, 0)
        // Допуск 1 px — верхняя рамка футера входит в его высоту.
        expect(Math.abs(gaps.navToScreen - inset)).toBeLessThanOrEqual(1)
        expect(Math.abs(gaps.mainToFooter)).toBeLessThanOrEqual(1)
      },
    )
  }

  test('зоны касания нижней панели не меньше 44 px', { tag: '@a11y' }, async ({ page }) => {
    await openPage(page, '/')
    const nav = page.getByRole('navigation', { name: t.nav.label })
    const targets = [
      ...(await nav.getByRole('link').all()),
      ...(await nav.getByRole('button').all()),
    ]
    expect(targets).toHaveLength(5)
    for (const target of targets) {
      const box = await target.boundingBox()
      expect(box?.width).toBeGreaterThanOrEqual(44)
      expect(box?.height).toBeGreaterThanOrEqual(44)
    }
  })
})
