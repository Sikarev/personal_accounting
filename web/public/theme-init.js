// Ранняя установка темы (техдолг №4): выполняется синхронно в <head> до первой отрисовки,
// поэтому при выбранной тёмной теме страница не вспыхивает светлой, пока грузится бандл.
//
// Отдельным файлом, а не инлайновым скриптом (ColorSchemeScript Mantine): CSP статики
// (security-headers.json) разрешает только скрипты с того же origin, без 'unsafe-inline'.
// Файл лежит в public/ — сборка копирует его как есть, service worker кладёт в precache
// (globPatterns '**/*.js' в vite.config.ts).
//
// Источник темы — тот же, что у приложения: значение менеджера цветовой схемы Mantine
// в localStorage ('light' | 'dark' | 'auto', выбирается в «Профиль → Тема»); 'auto' и пусто —
// по prefers-color-scheme. Дальше атрибутом управляет MantineProvider (defaultColorScheme
// 'auto' в AppProviders.tsx) — логика повторяет его setColorSchemeAttribute.
;(function () {
  var scheme = 'auto'
  try {
    var stored = window.localStorage.getItem('mantine-color-scheme-value')
    if (stored === 'light' || stored === 'dark') scheme = stored
  } catch {
    // localStorage недоступен (запрещён в настройках браузера) — тема системы.
  }
  var systemDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
  var computed = scheme === 'auto' ? (systemDark ? 'dark' : 'light') : scheme
  document.documentElement.setAttribute('data-mantine-color-scheme', computed)

  // Цвет строки состояния (<meta name="theme-color">, vite.config.ts → themeColorMeta): по
  // умолчанию две метки по prefers-color-scheme. При явно выбранной теме обе получают цвет
  // этой темы. Метки стоят в <head> раньше этого скрипта (injectTo: 'head-prepend').
  // При смене темы в приложении метки обновляет app/themeColor.ts.
  if (scheme === 'auto') return
  var metas = document.querySelectorAll('meta[name="theme-color"]')
  var color = null
  for (var i = 0; i < metas.length; i++) {
    var media = metas[i].getAttribute('media') || ''
    if (media.indexOf(computed) !== -1) color = metas[i].getAttribute('content')
  }
  if (!color) return
  for (var j = 0; j < metas.length; j++) metas[j].setAttribute('content', color)
})()
