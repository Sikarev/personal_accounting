// Замер производительности (ux.md §8): `pnpm perf` — Lighthouse по экранам и INP быстрого ввода.
//
// Что нужно запустить заранее (docs/performance.md → «Как мерить»):
//   1. API с данными: `API_ADDR=:8101 go run ./cmd/api` и `go run ./cmd/devseed -api
//      http://localhost:8101 -ops 2000` — devseed печатает cookie владельца;
//   2. production-сборку: `pnpm build && API_PROXY_TARGET=http://localhost:8101 pnpm preview`.
// Затем: PERF_COOKIE='pa_session=…' pnpm perf  (PERF_BASE — адрес preview, по умолчанию :4173;
// PERF_RUNS — прогонов Lighthouse на экран, по умолчанию 3, в таблицу идёт медиана; 0 — без
// Lighthouse; PERF_QA_RUNS — прогонов быстрого ввода на случай, по умолчанию 5).
//
// Lighthouse не в зависимостях проекта: он нужен только для ручного замера раз в этап,
// а тянет сотни пакетов. Запускается через `pnpm dlx` с зафиксированной версией, браузер —
// Chromium от Playwright (`pnpm exec playwright install chromium`).
//
// Lighthouse меряет только загрузку страницы, а INP — это отклик на действие. Поэтому
// быстрый ввод (открыть окно → сумма → чип → сохранить) прогоняется Playwright с теми же
// условиями, что у Lighthouse mobile (CPU ×4, сеть slow 4G — DevTools-троттлинг), а INP
// считается браузером — Event Timing API: длительность от ввода до следующей отрисовки.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { chromium, devices } from '@playwright/test'

const LIGHTHOUSE = 'lighthouse@13.7.0'
const base = (process.env.PERF_BASE ?? 'http://localhost:4173').replace(/\/$/, '')
const cookie = process.env.PERF_COOKIE
const runs = Number(process.env.PERF_RUNS ?? 3)
if (!cookie || !/^pa_session=[\w-]+$/.test(cookie)) {
  console.error("Нужна сессия: PERF_COOKIE='pa_session=…' (печатает devseed).")
  process.exit(1)
}

const work = mkdtempSync(join(tmpdir(), 'pa-perf-'))
const headersFile = join(work, 'headers.json')
writeFileSync(headersFile, JSON.stringify({ Cookie: cookie }))

// Экраны с загрузкой страницы. Вход — без cookie: гость видит его первым.
const pages = [
  { name: 'Вход', path: '/login', signedIn: false },
  { name: 'Главная', path: '/', signedIn: true },
  { name: 'Лента', path: '/transactions', signedIn: true },
  { name: 'Отчёты', path: '/reports', signedIn: true },
]

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]

function lighthouse(url, signedIn, out) {
  // Пресет по умолчанию — mobile: Moto G Power, slow 4G (RTT 150 мс, 1,6 Мбит/с),
  // CPU ×4, троттлинг симулированный (Lantern).
  const args = [
    'dlx',
    LIGHTHOUSE,
    url,
    '--only-categories=performance',
    '--output=json',
    `--output-path=${out}`,
    '--quiet',
    '--chrome-flags=--headless=new',
    ...(signedIn ? [`--extra-headers=${headersFile}`] : []),
  ]
  execFileSync('pnpm', args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, CHROME_PATH: chromium.executablePath() },
  })
  const report = JSON.parse(readFileSync(out, 'utf8'))
  if (report.runtimeError) throw new Error(`${url}: ${report.runtimeError.message}`)
  const a = report.audits
  return {
    score: Math.round(report.categories.performance.score * 100),
    fcp: a['first-contentful-paint'].numericValue,
    lcp: a['largest-contentful-paint'].numericValue,
    cls: a['cumulative-layout-shift'].numericValue,
    tbt: a['total-blocking-time'].numericValue,
    finalUrl: report.finalDisplayedUrl,
  }
}

const rows = []
for (const p of runs > 0 ? pages : []) {
  const results = []
  for (let i = 0; i < runs; i++) {
    results.push(
      lighthouse(`${base}${p.path}`, p.signedIn, join(work, `lh-${rows.length}-${i}.json`)),
    )
  }
  // Медиана — по каждой метрике отдельно: прогоны шумят.
  const pick = (k) => median(results.map((r) => r[k]))
  rows.push({
    ...p,
    score: pick('score'),
    fcp: pick('fcp'),
    lcp: pick('lcp'),
    cls: pick('cls'),
    tbt: pick('tbt'),
    finalUrl: results[0].finalUrl,
  })
}

// Быстрый ввод на телефоне: те же условия, что у Lighthouse mobile, но троттлинг
// настоящий (DevTools): задержка 562,5 мс и 1,47 Мбит/с — так Lighthouse применяет
// slow 4G, когда троттлинг не симулируется. Два случая: «сразу» — касание «+», как только
// главная отрисовала кнопку (чанк формы и её данные ещё могут грузиться), и «после
// загрузки» — когда фоновая подгрузка (requestIdleCallback в QuickAddProvider) прошла.
async function quickAdd({ settle }) {
  const browser = await chromium.launch()
  const context = await browser.newContext({
    ...devices['Moto G4'],
    viewport: { width: 412, height: 823 },
  })
  const url = new URL(base)
  const [name, value] = cookie.split('=')
  await context.addCookies([{ name, value, domain: url.hostname, path: '/' }])
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 562.5,
    downloadThroughput: (1474.56 * 1024) / 8,
    uploadThroughput: (675 * 1024) / 8,
  })
  // Event Timing: все события дольше 16 мс; CLS — сдвиги без недавнего ввода.
  await page.addInitScript(() => {
    window.__perf = { events: [], shifts: [] }
    new PerformanceObserver((list) => {
      for (const e of list.getEntries())
        if (e.interactionId)
          window.__perf.events.push({ id: e.interactionId, name: e.name, duration: e.duration })
    }).observe({ type: 'event', durationThreshold: 16, buffered: true })
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (!e.hadRecentInput) window.__perf.shifts.push(e.value)
    }).observe({ type: 'layout-shift', buffered: true })
  })

  const plus = page.getByRole('navigation').getByRole('button', { name: 'Добавить операцию' })
  await page.goto(`${base}/`)
  await plus.waitFor()
  if (settle) {
    await page.waitForLoadState('networkidle')
    // requestIdleCallback с timeout 3000 — к этому времени подгрузка точно началась.
    await page.waitForTimeout(3500)
    await page.waitForLoadState('networkidle')
  }
  const dialog = page.getByRole('dialog', { name: 'Новая операция' })
  const steps = {}
  // Взаимодействия шага — новые записи Event Timing после него.
  const step = async (label, action) => {
    const before = await page.evaluate(() => window.__perf.events.length)
    const started = Date.now()
    await action()
    const ms = Date.now() - started
    // Event Timing отдаёт запись после отрисовки — даём кадру закончиться.
    await page.waitForTimeout(300)
    const events = await page.evaluate((n) => window.__perf.events.slice(n), before)
    steps[label] = { ms, inp: Math.max(0, ...events.map((e) => e.duration)) }
  }
  await step('открыть окно', async () => {
    await plus.tap()
    await dialog.getByRole('textbox', { name: 'Сумма', exact: true }).waitFor()
    // Фокус в окне (в поле суммы) — можно вводить.
    await page.waitForFunction(() => document.activeElement?.closest('[role=dialog]') != null)
  })
  await step('сумма 590', () => page.keyboard.type('590'))
  // Сам input радиокнопки скрыт — касаемся обёртки чипа, как пользователь.
  await step('чип категории', () =>
    dialog
      .getByRole('group', { name: 'Частые категории' })
      .getByRole('radio')
      .first()
      .locator('..')
      .tap(),
  )
  await step('сохранить (Enter → тост)', async () => {
    await page.keyboard.press('Enter')
    await page
      .getByText(/^Расход /)
      .first()
      .waitFor()
  })
  const shifts = await page.evaluate(() => window.__perf.shifts)
  await browser.close()
  return { steps, cls: shifts.reduce((s, v) => s + v, 0) }
}

const qaRuns = Number(process.env.PERF_QA_RUNS ?? 5)
const qa = {}
for (const [label, settle] of [
  ['сразу', false],
  ['после загрузки', true],
]) {
  const results = []
  for (let i = 0; i < qaRuns; i++) results.push(await quickAdd({ settle }))
  qa[label] = results
}

const s = (ms) => (ms / 1000).toFixed(2).replace('.', ',') + ' с'
console.log(
  `\nLighthouse ${LIGHTHOUSE.split('@')[1]}, mobile (Moto G Power, slow 4G, CPU ×4), медиана из ${runs}:\n`,
)
console.log('| Экран | Performance | FCP | LCP | CLS | TBT |')
console.log('|---|---|---|---|---|---|')
for (const r of rows) {
  console.log(
    `| ${r.name} (\`${r.path}\`) | ${r.score} | ${s(r.fcp)} | ${s(r.lcp)} | ${r.cls.toFixed(3).replace('.', ',')} | ${Math.round(r.tbt)} мс |`,
  )
}
for (const r of rows) {
  // /reports сам переходит на /reports/categories — это не ошибка; /login вместо экрана — нет сессии.
  if (r.signedIn && new URL(r.finalUrl).pathname.startsWith('/login'))
    console.warn(`Внимание: ${r.path} → ${r.finalUrl} — сессия не действует, PERF_COOKIE устарел?`)
}

console.log(
  `\nБыстрый ввод (Playwright, Moto G4, CPU ×4, slow 4G), ${qaRuns} прогонов: медиана / худший.`,
)
console.log('Время — от действия до результата; INP — Event Timing (ввод → следующая отрисовка).\n')
console.log('| Шаг | Случай | Время | INP |')
console.log('|---|---|---|---|')
for (const [label, results] of Object.entries(qa)) {
  if (results.length === 0) continue
  for (const stepName of Object.keys(results[0].steps)) {
    const ms = results.map((r) => r.steps[stepName].ms)
    const inp = results.map((r) => r.steps[stepName].inp)
    console.log(
      `| ${stepName} | ${label} | ${median(ms)} / ${Math.max(...ms)} мс | ${Math.round(median(inp))} / ${Math.round(Math.max(...inp))} мс |`,
    )
  }
}
for (const [label, results] of Object.entries(qa)) {
  if (results.length === 0) continue
  const cls = results.map((r) => r.cls)
  console.log(`CLS за сценарий (${label}): худший ${Math.max(...cls).toFixed(3)}`)
}
