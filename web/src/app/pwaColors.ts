/**
 * Цвета установленного приложения (манифест PWA и `<meta name="theme-color">`):
 * фон страницы `--mantine-color-body` в светлой и тёмной теме — заставка при запуске
 * и строка состояния сливаются с экраном, а не вспыхивают другим цветом.
 *
 * Строками, а не из `theme.ts`: файл читает и vite.config.ts (Node, без Mantine).
 * Совпадение с темой проверяет `pwaColors.test.ts`.
 */
export const pwaColors = {
  /** `--mantine-color-body` светлой темы — `theme.white`. */
  light: '#ffffff',
  /** `--mantine-color-body` тёмной темы — `dark-7`. */
  dark: '#242424',
} as const
