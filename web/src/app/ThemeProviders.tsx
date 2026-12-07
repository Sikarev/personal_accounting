import { MantineProvider } from '@mantine/core'
import { Notifications } from '@mantine/notifications'
import type { ReactNode } from 'react'

import { useMobileLayout } from '../shared/lib/useMobileLayout'
import { cssVariablesResolver, theme } from '../theme'
import classes from './AppProviders.module.css'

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

function AppNotifications() {
  const mobile = useMobileLayout()
  // В мобильной раскладке тосты сверху по центру: снизу их закрывала бы клавиатура —
  // после сохранения в быстром вводе фокус возвращается в сумму, и клавиатура остаётся
  // поднятой. На desktop — в правом нижнем углу, не перекрывая контент.
  return (
    <Notifications
      position={mobile ? 'top-center' : 'bottom-right'}
      classNames={{ root: mobile ? classes.belowSafeArea : undefined }}
    />
  )
}
