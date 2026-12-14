import { Suspense } from 'react'
import { Outlet, useLocation } from 'react-router'

import { LoadErrorBoundary } from './components/LoadErrorBoundary'
import { PageLoading } from './components/PageLoading'

/**
 * Обёртка экранов внутри оболочки (App.tsx) для ленивых маршрутов (`React.lazy`):
 * - пока чанк экрана грузится — скелетон страницы, но только если дольше 300 мс (ux.md, §4);
 * - чанк не загрузился (нет сети; после выкладки новой версии старого файла уже нет) —
 *   «Не удалось загрузить экран» с «Обновить страницу» вместо белого экрана; меню остаётся.
 *
 * Ключ — путь: переход на другой экран сбрасывает ошибку, и он грузится заново.
 */
export function RouteBoundary() {
  const { pathname } = useLocation()
  return (
    <LoadErrorBoundary key={pathname}>
      <Suspense fallback={<PageLoading />}>
        <Outlet />
      </Suspense>
    </LoadErrorBoundary>
  )
}
