import { useEffect, type RefObject } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router'

/**
 * Связь окна с React Router (`useCloseOnBack`): замена адреса изнутри открытого окна
 * (`replace: true` — фильтры, вкладки) стирает метку окна в `history.state` — возвращаем её;
 * переход с заменой адреса для закрытия окна — через роутер, чтобы он увидел новый адрес.
 */
export function RouterSync({
  onReplace,
  replaceUrlRef,
}: {
  onReplace: () => void
  replaceUrlRef: RefObject<((url: string) => void) | null>
}) {
  const location = useLocation()
  const navigationType = useNavigationType()
  const navigate = useNavigate()

  useEffect(() => {
    replaceUrlRef.current = (url) => {
      const { pathname, search, hash } = new URL(url)
      void navigate(pathname + search + hash, { replace: true })
    }
  }, [navigate, replaceUrlRef])

  useEffect(() => {
    if (navigationType === 'REPLACE') onReplace()
  }, [location, navigationType, onReplace])

  return null
}
