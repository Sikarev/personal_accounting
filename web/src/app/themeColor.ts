import { useMantineColorScheme, type MantineColorScheme } from '@mantine/core'
import { useEffect } from 'react'

import { pwaColors } from './pwaColors'

/**
 * Цвет строки состояния (`<meta name="theme-color">`) по выбранной теме. Меток две, по
 * `prefers-color-scheme` (vite.config.ts → `themeColorMeta`): при теме «Как в системе»
 * каждая получает цвет своей темы, при явно выбранной — обе цвет выбранной. До загрузки
 * приложения то же делает `public/theme-init.js`.
 */
export function applyThemeColor(scheme: MantineColorScheme): void {
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
    const media: keyof typeof pwaColors = meta.media.includes('dark') ? 'dark' : 'light'
    meta.content = pwaColors[scheme === 'auto' ? media : scheme]
  })
}

/** Держит `<meta name="theme-color">` в согласии с темой, выбранной в профиле. */
export function useThemeColorMeta(): void {
  const { colorScheme } = useMantineColorScheme()
  useEffect(() => applyThemeColor(colorScheme), [colorScheme])
}
