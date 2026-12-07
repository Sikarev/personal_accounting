import { readFileSync } from 'node:fs'

import { type Page } from '@playwright/test'

import { pwaColors } from '../src/app/pwaColors.ts'
import { expect, mockSignedOut, test } from './support.ts'

// Заголовки безопасности статики, работа проверки CSP в e2e и ранняя установка темы.

const securityHeaders = JSON.parse(
  readFileSync(new URL('../security-headers.json', import.meta.url), 'utf8'),
) as Record<string, string>

test.describe('заголовки безопасности статики', () => {
  test('страница и скрипты отдаются с заголовками из security-headers.json', async ({ page }) => {
    await mockSignedOut(page)
    const scripts: string[] = []
    page.on('response', (response) => {
      if (response.request().resourceType() === 'script') scripts.push(response.url())
    })
    const response = await page.goto('/login')
    expect(response).not.toBeNull()
    const headers = await response!.allHeaders()
    for (const [name, value] of Object.entries(securityHeaders)) {
      expect(headers[name.toLowerCase()], name).toBe(value)
    }
    // theme-init.js — отдельный файл с того же origin, CSP его пропускает.
    expect(scripts.some((url) => url.endsWith('/theme-init.js'))).toBe(true)
  })

  test('нарушение CSP ловится: инлайновый скрипт не выполняется', async ({
    page,
    cspViolations,
  }) => {
    await mockSignedOut(page)
    await page.goto('/login')
    const executed = await page.evaluate(() => {
      const script = document.createElement('script')
      script.textContent = 'window.__inlineRan = true'
      document.head.append(script)
      return (window as Window & { __inlineRan?: boolean }).__inlineRan === true
    })
    expect(executed).toBe(false)
    await expect.poll(() => cspViolations.length).toBeGreaterThan(0)
    // Нарушение вызвано намеренно — проверка в support.ts его не засчитывает.
    cspViolations.length = 0
  })
})

test.describe('ранняя установка темы', () => {
  // Бандл приложения не грузится: всё, что видно, — работа theme-init.js и CSS
  // до запуска React. Так проверяется первый кадр без белой вспышки.
  test.beforeEach(async ({ page }) => {
    await mockSignedOut(page)
    await page.route('**/assets/index-*.js', (route) => route.abort())
  })

  const bodyBackground = (page: Page) =>
    page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  const themeColors = (page: Page) =>
    page
      .locator('meta[name="theme-color"]')
      .evaluateAll((metas) => metas.map((meta) => meta.getAttribute('content')))

  test('выбрана тёмная тема — тёмный фон до загрузки приложения', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('mantine-color-scheme-value', 'dark'))
    await page.goto('/login')
    await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', 'dark')
    // #242424 — фон тёмной темы (pwaColors.dark).
    expect(await bodyBackground(page)).toBe('rgb(36, 36, 36)')
    expect(await themeColors(page)).toEqual([pwaColors.dark, pwaColors.dark])
    // Приложение действительно не запускалось.
    await expect(page.locator('#root')).toBeEmpty()
  })

  test('выбрана светлая тема — светлая и при тёмной системной', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.addInitScript(() => localStorage.setItem('mantine-color-scheme-value', 'light'))
    await page.goto('/login')
    await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', 'light')
    expect(await bodyBackground(page)).toBe('rgb(255, 255, 255)')
    expect(await themeColors(page)).toEqual([pwaColors.light, pwaColors.light])
  })

  test('«как в системе» — по prefers-color-scheme', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto('/login')
    await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', 'dark')
    expect(await bodyBackground(page)).toBe('rgb(36, 36, 36)')
    // Метки theme-color не тронуты: каждая — для своей системной темы.
    expect(await themeColors(page)).toEqual([pwaColors.light, pwaColors.dark])
  })
})
