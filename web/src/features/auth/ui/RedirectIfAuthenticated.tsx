import { Navigate, Outlet, useSearchParams } from 'react-router'

import { useGetMe } from '@/shared/api'
import { safeNextPath } from '@/shared/lib/safeNext'
import { useDelayedLoading } from '@/shared/lib/useDelayedLoading'
import { SessionSkeleton } from './components/SessionSkeleton'

/**
 * Экраны входа и регистрации: вошедшего пользователя сразу отправляют туда,
 * куда он шёл (`next`), или на главную.
 */
export function RedirectIfAuthenticated() {
  const me = useGetMe()
  const [params] = useSearchParams()
  const showSkeleton = useDelayedLoading(me.isPending)

  if (me.data) return <Navigate to={safeNextPath(params.get('next'))} replace />
  // Без сети /me на паузе: показываем форму (отправка без сети заблокирована явно),
  // а не вечный скелетон. Появится сеть и окажется, что вход есть, — уйдём по `next`.
  if (me.isPending && me.fetchStatus !== 'paused') return showSkeleton ? <SessionSkeleton /> : null
  // 401 — обычный случай: не вошёл. Ошибка сети тоже показывает форму: при отправке
  // пользователь увидит понятное сообщение о связи.
  return <Outlet />
}
