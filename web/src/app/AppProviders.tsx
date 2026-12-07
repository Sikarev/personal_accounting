import { QueryClientProvider } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'

import { handleUnauthorized } from '../features/auth/unauthorized'
import { createQueryClient } from '../shared/api'
import { AppUpdatePrompt } from './layout/AppUpdatePrompt'
import { NetworkBanner } from './layout/NetworkBanner'
import { useThemeColorMeta } from './themeColor'
import { ThemeProviders } from './ThemeProviders'

/** Цвет строки состояния по выбранной теме (только приложение: в Storybook меток нет). */
function ThemeColorMeta() {
  useThemeColorMeta()
  return null
}

/**
 * Все провайдеры приложения. Роутер — снаружи (main.tsx), чтобы тесты могли подставить свой;
 * он обязателен: при 401 отсюда выполняется переход на экран входа.
 */
export function AppProviders({ children }: { children: ReactNode }) {
  // navigate — через ref: клиент создаётся один раз, а функция из хука может смениться.
  const navigate = useNavigate()
  const navigateRef = useRef(navigate)
  useEffect(() => {
    navigateRef.current = navigate
  }, [navigate])

  // Клиент создаётся один раз на жизнь приложения (useState, а не модульная переменная —
  // так он не переживает hot reload с устаревшим кэшем).
  // Ref читается не при рендере, а позже, когда придёт ошибка, — линтер этого не различает.
  // oxlint-disable-next-line react/refs
  const [queryClient] = useState(() => {
    const client = createQueryClient({
      // 401 на любом запросе — сессия кончилась: на экран входа (features/auth/unauthorized.ts).
      onUnauthorized: () => handleUnauthorized(client, navigateRef.current),
    })
    return client
  })

  return (
    <ThemeProviders>
      <ThemeColorMeta />
      <QueryClientProvider client={queryClient}>
        {children}
        {/* После маршрутов: плашка прилипает к низу экрана и видна на любом экране. */}
        <NetworkBanner />
      </QueryClientProvider>
      {/* Service worker есть только в production-сборке (vite-plugin-pwa). */}
      {import.meta.env.PROD && <AppUpdatePrompt />}
    </ThemeProviders>
  )
}
