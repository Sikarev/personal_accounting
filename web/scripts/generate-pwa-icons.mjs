// Иконки PWA из public/favicon.svg: `pnpm generate:icons` (результат коммитится).
//
// Отдельный генератор не нужен: SVG рисует Chromium, уже установленный для Playwright
// (`pnpm exec playwright install chromium`), и снимает PNG нужного размера.
// Поменяли favicon.svg — перезапустите скрипт и закоммитьте public/*.png.
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { chromium } from '@playwright/test'

const publicDir = fileURLToPath(new URL('../public/', import.meta.url))

const svg = (await readFile(new URL('../public/favicon.svg', import.meta.url))).toString()
const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`

// Цвет плашки знака (fill у <rect> в favicon.svg) — им же заливается фон maskable- и
// apple-иконок: углы плашки сливаются с фоном, остаётся знак на сплошном цвете.
const plate = /<rect[^>]*\sfill="(#[0-9a-fA-F]{3,8})"/.exec(svg)?.[1]
if (!plate) throw new Error('favicon.svg: не найден <rect fill="#…"> — цвет плашки')

const icons = [
  // Обычные иконки (purpose: any): знак со скруглённой плашкой, вне плашки — прозрачно.
  { file: 'pwa-192x192.png', size: 192, scale: 1, background: null },
  { file: 'pwa-512x512.png', size: 512, scale: 1, background: null },
  // Maskable: система обрезает иконку кругом или «сквиркелом» — сам знак (≈60 % плашки)
  // целиком внутри безопасной зоны (круг диаметром 80 % стороны); фон сплошной.
  { file: 'maskable-icon-512x512.png', size: 512, scale: 0.8, background: plate },
  // iOS заливает прозрачное чёрным и скругляет углы сам — фон сплошной, без своих углов.
  { file: 'apple-touch-icon-180x180.png', size: 180, scale: 1, background: plate },
]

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
