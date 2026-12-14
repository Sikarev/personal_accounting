import { MantineProvider } from '@mantine/core'
import type { ReactNode } from 'react'

import { cssVariablesResolver, theme } from '@/theme'
import { AppNotifications } from './components/AppNotifications'

// Отдельный модуль, а не часть AppProviders: Storybook импортирует только тему и тосты,
// а AppProviders тянет AppUpdatePrompt с виртуальным модулем vite-plugin-pwa, которого
// в сборке Storybook нет (плагин там отключён) — build-storybook падал.

/** Тема и тосты: всё, что нужно компонентам Mantine. Используется и в Storybook. */
export function ThemeProviders({
  children,
  forceColorScheme,
}: {
  children: ReactNode
  /** Принудительная тема (Storybook). В приложении — по настройке системы. */
  forceColorScheme?: 'light' | 'dark'
}) {
  return (
    <MantineProvider
      theme={theme}
      cssVariablesResolver={cssVariablesResolver}
      defaultColorScheme="auto"
      forceColorScheme={forceColorScheme}
    >
      <AppNotifications />
      {children}
    </MantineProvider>
  )
}
