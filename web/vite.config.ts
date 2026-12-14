/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url'

import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

import securityHeaders from './security-headers.json' with { type: 'json' }
import { pwaColors } from './src/app/pwaColors.ts'

// Куда dev-сервер проксирует /api. По умолчанию — API на :8080; в соседнем worktree
// можно запустить API на другом порту: API_PROXY_TARGET=http://localhost:8091 pnpm dev.
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:8080'

// PWA (requirements.md §7): устанавливается на домашний экран, оболочка открывается из
// кэша service worker. Офлайн-ввода нет — ответы API не кэшируются, без сети приложение
// показывает плашку «Нет соединения» (app/layout/NetworkBanner).
const pwa = VitePWA({
  // Новая версия не подменяет текущую сама: service worker ждёт, пока закроют все
  // вкладки (тогда она и применится при следующем открытии), а открытой вкладке
  // предлагается тост «Обновить» (app/layout/AppUpdatePrompt). Перезагрузка без
  // согласия могла бы потерять введённое в форме, поэтому перезагружается только
  // вкладка, где нажали «Обновить» (onNeedReload); остальным — тост «Приложение
  // обновлено» с кнопкой перезагрузки.
  registerType: 'prompt',
  // Регистрация — из кода приложения (useRegisterSW), не отдельным скриптом.
  injectRegister: false,
  // Иконки в public/ — из favicon.svg скриптом `pnpm generate:icons`.
  // Иконки манифеста плагин по умолчанию добавляет в precache — не нужно (см. ниже).
  includeManifestIcons: false,
  manifest: {
    id: '/',
    name: 'Домашняя бухгалтерия',
    short_name: 'Бухгалтерия',
    description: 'Учёт личных и семейных финансов',
    lang: 'ru',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    theme_color: pwaColors.light,
    background_color: pwaColors.light,
    icons: [
      { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
      {
        src: '/maskable-icon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  },
  workbox: {
    // Precache — только оболочка: index.html, весь JS и CSS, favicon и шрифты.
    // Ленивые чанки экранов — тоже (весь precache ~0,58 МБ в сжатом виде, из них шрифт
    // ~0,07 МБ, против ~0,32 МБ первой загрузки; качается один раз в фоне после неё и
    // потом только при новой версии): экраны открываются без сети
    // с плашкой, а вкладка со старой версией после выкладки не получает 404 на чанк,
    // которого на сервере уже нет (старый service worker отдаёт свой набор целиком).
    // PNG-иконки не кэшируются: их берёт браузер при установке, приложению они не нужны.
    // Шрифт — свой subset из двух файлов (src/app/fonts/, scripts/subset-font.py).
    globPatterns: ['**/*.{js,css,html}', 'favicon.svg', 'assets/inter-*.woff2'],
    // Навигация по адресам SPA (/transactions, /settings/…) — из index.html в кэше.
    navigateFallback: '/index.html',
    // …кроме API и служебного /healthz: их ответы service worker не трогает вовсе.
    navigateFallbackDenylist: [/^\/api(\/|$)/, /^\/healthz$/],
    // runtimeCaching не задан: ни ответы /api, ни что-то ещё в кэш во время работы
    // не попадает — только precache сборки.
    cleanupOutdatedCaches: true,
  },
})

/**
 * `<meta name="theme-color">` для светлой и тёмной системной темы (строка состояния).
 * В начало `<head>`: их читает и правит по выбранной теме `public/theme-init.js`,
 * подключённый в index.html синхронно, — к его запуску метки уже должны быть разобраны.
 * `head-prepend` ставит их перед `<meta charset>`, а объявление кодировки обязано остаться
 * в первых 1024 байтах документа (HTML-спецификация; иначе браузер может угадать кодировку
 * и исказить кириллицу). Две короткие метки — ~170 байт; много вставок `head-prepend`
 * не добавлять — ставить их в `head`.
 */
function themeColorMeta(): Plugin {
  return {
    name: 'app-theme-color',
    transformIndexHtml: () =>
      (['light', 'dark'] as const).map((scheme) => ({
        tag: 'meta',
        attrs: {
          name: 'theme-color',
          media: `(prefers-color-scheme: ${scheme})`,
          content: pwaColors[scheme],
        },
        injectTo: 'head-prepend',
      })),
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), pwa, themeColorMeta()],
  resolve: {
    // `@/shared/ui` вместо `../../../shared/ui`; для типов — `paths` в tsconfig.app.json.
    // Его же берут Vitest и Storybook. Файлы, которые импортируют этот конфиг и e2e
    // (`pwaColors.ts`, `ru.ts`), выполняются в Node без Vite — в них алиаса быть не должно.
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    // Бюджет проекта — 250 КБ gzip на первую загрузку (ux.md §8), его проверяем отдельно.
    // Ленивый чанк «Отчётов» с графиками (recharts) больше 500 КБ до сжатия осознанно:
    // он грузится только на этом экране, делить его искусственно незачем.
    chunkSizeWarningLimit: 600,
  },
  preview: {
    // Заголовки безопасности статики (CSP и др.) — из общего файла: его же возьмёт
    // конфигурация обратного прокси в production. `vite preview` — это и e2e (Playwright),
    // поэтому все e2e идут под этой CSP. Dev-сервер (`pnpm dev`) — без CSP: HMR Vite
    // и React Refresh вставляют инлайн-скрипты.
    headers: securityHeaders,
  },
  server: {
    // В разработке фронт и API на одном origin: cookie сессии работают без CORS.
    // changeOrigin: false — заголовок Host остаётся адресом dev-сервера. Короткая запись
    // ('/api': target) подменяет Host на адрес API, и защита от CSRF в API
    // (http.CrossOriginProtection) отклоняла запросы с телефона по адресу в локальной
    // сети: там браузер не шлёт Sec-Fetch-Site (только для localhost и HTTPS), и API
    // сравнивает Origin с Host — а они расходились.
    proxy: {
      '/api': { target: apiTarget, changeOrigin: false },
      '/healthz': { target: apiTarget, changeOrigin: false },
    },
  },
  test: {
    // Юнит-тесты — чистые функции (форматтеры) и хуки через renderToString, DOM не нужен.
    // Компоненты проверяются в Storybook и Playwright (e2e/).
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
