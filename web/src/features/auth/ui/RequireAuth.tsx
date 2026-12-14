import { Navigate, Outlet, useLocation } from 'react-router'

import { isUnauthorizedError, useGetMe } from '@/shared/api'
import { useDelayedLoading } from '@/shared/lib/useDelayedLoading'
import { loginPath } from '@/shared/navigation/paths'
import { SessionError } from './components/SessionError'
import { SessionOffline } from './components/SessionOffline'
import { SessionSkeleton } from './components/SessionSkeleton'

/**
 * Защищённая часть приложения: пускает дальше, только если `/me` ответил.
 *
 * - `/me` грузится — ничего (быстрый ответ) или скелетон, если дольше 300 мс;
 *   форму входа не показываем, чтобы она не мигнула у вошедшего пользователя.
 * - 401 — на экран входа с возвратом сюда же. Обычно раньше это делает глобальный
 *   обработчик (`handleUnauthorized`), здесь — запасной путь.
 * - Сеть или сервер — экран ошибки с повтором.
 * - Браузер без сети (запрос `/me` на паузе, см. `syncQueryOnlineManager`) — «Нет
 *   соединения»: запрос сам выполнится, когда сеть появится, кнопка повтора не нужна.
 */
export function RequireAuth() {
  const me = useGetMe()
  const location = useLocation()
  const showSkeleton = useDelayedLoading(me.isPending)

  if (me.data) return <Outlet />
  if (me.isPending && me.fetchStatus === 'paused') return <SessionOffline />
  if (me.isPending) return showSkeleton ? <SessionSkeleton /> : null
  if (isUnauthorizedError(me.error)) {
    return <Navigate to={loginPath(location.pathname + location.search + location.hash)} replace />
  }
  return (
    <SessionError error={me.error} onRetry={() => void me.refetch()} retrying={me.isFetching} />
  )
}
