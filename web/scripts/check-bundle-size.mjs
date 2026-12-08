// Бюджет первой загрузки: `pnpm check:bundle` после `pnpm build` (в CI — шаг после сборки).
//
// Первая загрузка — то, что браузер качает по dist/index.html до первой отрисовки любого
// экрана: скрипты (`<script src>`, модульный бандл), `modulepreload` (статические импорты
// бандла — Vite перечисляет их все) и стили. Ленивые экраны (`lazy()` в App.tsx) сюда
// не входят — их качает переход на экран.
//
// Размер — gzip уровня 9, КБ = 1000 байт — как в выводе `vite build`. Прокси может сжимать
// слабее (gzip 6 — на 1–2 % больше) или сильнее (Brotli — на ~15 % меньше); бюджет — по gzip.
// Без зависимостей: только node:zlib.
import { readFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'

// ux.md §8 «Производительность»: JS первой загрузки ≤ 250 КБ gzip. Порог меняется
// только вместе с ux.md.
const JS_BUDGET_KB = 250

const dist = new URL('../dist/', import.meta.url)

let html
try {
  html = await readFile(new URL('index.html', dist), 'utf8')
} catch {
  console.error('Нет dist/index.html — сначала `pnpm build`.')
  process.exit(1)
}

/** Атрибуты всех тегов `<tag …>` из index.html — без парсера: разметку пишет Vite, она простая. */
function tags(tag) {
  return [...html.matchAll(new RegExp(`<${tag}\\b([^>]*)>`, 'g'))].map(([, attrs]) =>
    Object.fromEntries(
      [...attrs.matchAll(/([\w-]+)(?:\s*=\s*"([^"]*)")?/g)].map(([, k, v]) => [k, v ?? '']),
    ),
  )
}

const js = [
  ...tags('script')
    .filter((a) => a.src)
    .map((a) => a.src),
  ...tags('link')
    .filter((a) => a.rel === 'modulepreload')
    .map((a) => a.href),
]
const css = tags('link')
  .filter((a) => a.rel === 'stylesheet')
  .map((a) => a.href)
const fonts = tags('link')
  .filter((a) => a.rel === 'preload' && a.as === 'font')
  .map((a) => a.href)

async function sizes(urls) {
  const rows = []
  for (const url of urls) {
    // Адреса в index.html абсолютные от корня сайта (/assets/…, /theme-init.js) — это dist/.
    const body = await readFile(new URL(`.${new URL(url, 'http://x').pathname}`, dist))
    rows.push({ url, raw: body.length, gzip: gzipSync(body, { level: 9 }).length })
  }
  return rows
}

const kb = (bytes) => (bytes / 1000).toFixed(1)
const sum = (rows, key) => rows.reduce((s, r) => s + r[key], 0)

function print(title, rows, compressed = true) {
  console.log(`${title}:`)
  for (const r of rows) {
    console.log(
      `  ${r.url.padEnd(48)} ${kb(r.raw).padStart(7)} КБ${compressed ? `  gzip ${kb(r.gzip).padStart(6)} КБ` : ''}`,
    )
  }
  console.log(
    `  ${'итого'.padEnd(48)} ${kb(sum(rows, 'raw')).padStart(7)} КБ${compressed ? `  gzip ${kb(sum(rows, 'gzip')).padStart(6)} КБ` : ''}`,
  )
}

const jsRows = await sizes(js)
const cssRows = await sizes(css)
const fontRows = await sizes(fonts)
if (jsRows.length === 0) {
  console.error('В dist/index.html не найдено ни одного скрипта — разметка сборки изменилась?')
  process.exit(1)
}

print('JS первой загрузки', jsRows)
print('CSS первой загрузки', cssRows)
// woff2 уже сжат — gzip его не уменьшает, показываем как есть.
if (fontRows.length > 0) print('Шрифты (preload)', fontRows, false)

const jsGzip = sum(jsRows, 'gzip') / 1000
if (jsGzip > JS_BUDGET_KB) {
  console.error(
    `\nБюджет превышен: JS первой загрузки ${jsGzip.toFixed(1)} КБ gzip > ${JS_BUDGET_KB} КБ (ux.md §8). ` +
      'Вынесите экран или тяжёлую библиотеку в ленивый чанк (lazy() в App.tsx).',
  )
  process.exit(1)
}
console.log(
  `\nJS первой загрузки ${jsGzip.toFixed(1)} из ${JS_BUDGET_KB} КБ gzip (ux.md §8) — в бюджете.`,
)
