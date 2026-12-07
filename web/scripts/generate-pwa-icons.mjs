// Иконки PWA из public/favicon.svg: `pnpm generate:icons` (результат коммитится).
//
// Отдельный генератор не нужен: SVG рисует Chromium, уже установленный для Playwright
// (`pnpm exec playwright install chromium`), и снимает PNG нужного размера.
// Поменяли favicon.svg — перезапустите скрипт и закоммитьте public/*.png.
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { chromium } from '@playwright/test'

const publicDir = fileURLToPath(new URL('../public/', import.meta.url))

// Фон maskable- и apple-иконок — фон светлой темы (--mantine-color-body), как
// background_color манифеста (vite.config.ts).
const BACKGROUND = '#ffffff'

const icons = [
  // Обычные иконки (purpose: any): прозрачный фон, знак почти во весь размер.
  { file: 'pwa-192x192.png', size: 192, scale: 0.9, background: null },
  { file: 'pwa-512x512.png', size: 512, scale: 0.9, background: null },
  // Maskable: система обрезает иконку кругом или «сквиркелом» — знак целиком внутри
  // безопасной зоны (круг диаметром 80 % стороны), поэтому он меньше; фон сплошной.
  { file: 'maskable-icon-512x512.png', size: 512, scale: 0.56, background: BACKGROUND },
  // iOS заливает прозрачное чёрным и скругляет углы сам — фон сплошной, знак с полями.
  { file: 'apple-touch-icon-180x180.png', size: 180, scale: 0.7, background: BACKGROUND },
]

const svg = await readFile(new URL('../public/favicon.svg', import.meta.url))
const src = `data:image/svg+xml;base64,${svg.toString('base64')}`

const browser = await chromium.launch()
try {
  for (const icon of icons) {
    const page = await browser.newPage({ viewport: { width: icon.size, height: icon.size } })
    await page.setContent(`<!doctype html>
      <style>
        html, body { margin: 0; width: 100%; height: 100%; }
        body {
          display: flex; align-items: center; justify-content: center;
          background: ${icon.background ?? 'transparent'};
        }
        img { width: ${icon.scale * 100}%; height: ${icon.scale * 100}%; object-fit: contain; }
      </style>
      <img src="${src}" alt="">`)
    await page.locator('img').evaluate((img) => img.decode())
    await page.screenshot({
      path: `${publicDir}${icon.file}`,
      omitBackground: icon.background === null,
    })
    await page.close()
    console.log(`public/${icon.file}`)
  }
} finally {
  await browser.close()
}
