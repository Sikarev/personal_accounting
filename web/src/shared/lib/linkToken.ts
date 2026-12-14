import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { ApiError } from '@/shared/api'

/**
 * Одноразовые токены из ссылок писем и приглашений (`/verify-email`, `/reset-password`,
 * `/confirm-email`, `/invite`; техдолг №26, №55).
 *
 * API кладёт токен во фрагмент — `#token=…`: фрагмент браузер не отправляет на сервер,
 * он не попадает в логи прокси и в `Referer`. Письма, отправленные до этого, ведут
 * на `?token=…` — такие ссылки тоже принимаются.
 *
 * Прочитанный токен сразу убирается из адресной строки (замена записи истории), а сам
 * хранится в `sessionStorage` вкладки: страница переживает перезагрузку, повтор после
 * ошибки и (у приглашения) переход на вход или регистрацию и обратно. После успеха
 * сценария токен забывается (`forget`). На сервер токен уходит только в теле `POST`.
 */

/** Куда сохраняется токен страницы: ключ `sessionStorage`. */
export type LinkTokenScope = 'verify-email' | 'reset-password' | 'confirm-email' | 'invite'

const storageKey = (scope: LinkTokenScope) => `linkToken:${scope}`

/**
 * Токен из адреса: сначала фрагмент (`#token=…`), потом query (`?token=…`, старые письма).
 * `search` — query без `token` (остальные параметры сохраняются), `null` — токена в адресе нет.
 */
export function extractLinkToken(
  search: string,
  hash: string,
): { token: string; search: string } | null {
  const query = new URLSearchParams(search)
  const fromHash = new URLSearchParams(hash.replace(/^#/, '')).get('token')
  const fromQuery = query.get('token')
  if (fromHash === null && fromQuery === null) return null
  // Пустой `#token=` тоже убирается из адреса; токеном он не считается.
  query.delete('token')
  const rest = query.toString()
  return { token: fromHash || fromQuery || '', search: rest ? `?${rest}` : '' }
}

/** Сохранённый токен страницы или `''`. Хранилище может быть недоступно — тогда `''`. */
export function readLinkToken(scope: LinkTokenScope): string {
  try {
    return sessionStorage.getItem(storageKey(scope)) ?? ''
  } catch {
    return ''
  }
}

function writeLinkToken(scope: LinkTokenScope, token: string): void {
  try {
    if (token) sessionStorage.setItem(storageKey(scope), token)
    else sessionStorage.removeItem(storageKey(scope))
  } catch {
    // Без хранилища токен живёт только в состоянии страницы — до перезагрузки.
  }
}

/**
 * Забыть токен: сценарий завершён (e-mail подтверждён, пароль задан, вступил в семью)
 * или сервер ответил, что токен недействителен.
 */
export function forgetLinkToken(scope: LinkTokenScope): void {
  writeLinkToken(scope, '')
}

/**
 * Сервер ответил, что токен недействителен: 422 с `invalid_token` у поля `field`
 * (`token`, у регистрации по приглашению — `inviteToken`). Такой токен хранить незачем.
 */
export function isInvalidTokenError(error: unknown, field = 'token'): boolean {
  return (
    error instanceof ApiError &&
    error.status === 422 &&
    !!error.problem?.errors?.some((e) => e?.field === field && e?.code === 'invalid_token')
  )
}

/**
 * Забыть все токены вкладки — при выходе из аккаунта и при истёкшей сессии. Иначе на общем
 * компьютере следующий человек в той же вкладке получил бы недоделанный сценарий прежнего
 * (его ссылку сброса пароля или приглашение).
 */
export function forgetAllLinkTokens(): void {
  try {
    // Ключи собираются заранее: удаление по ходу обхода сдвигает индексы.
    const keys = Array.from({ length: sessionStorage.length }, (_, i) => sessionStorage.key(i))
    for (const key of keys) if (key?.startsWith('linkToken:')) sessionStorage.removeItem(key)
  } catch {
    // Хранилище недоступно — и токенов в нём нет.
  }
}

/**
 * Токен страницы из ссылки: из адреса (и тогда адрес очищается) или сохранённый ранее
 * в этой вкладке. `''` — токена нет.
 */
export function useLinkToken(scope: LinkTokenScope): string {
  const location = useLocation()
  const navigate = useNavigate()
  // Читается один раз при монтировании: после очистки адреса токен остаётся в состоянии.
  const [initial] = useState(() => {
    const fromUrl = extractLinkToken(location.search, location.hash)
    if (fromUrl) writeLinkToken(scope, fromUrl.token)
    return { token: fromUrl ? fromUrl.token : readLinkToken(scope), cleanSearch: fromUrl?.search }
  })

  // Убрать токен из адреса: замена записи — ни в адресной строке, ни в истории «Назад»
  // его не остаётся. Ref — один переход и в StrictMode.
  const cleaned = useRef(false)
  const { pathname, state } = location
  useEffect(() => {
    if (initial.cleanSearch === undefined || cleaned.current) return
    cleaned.current = true
    void navigate({ pathname, search: initial.cleanSearch }, { replace: true, state })
  }, [initial, navigate, pathname, state])

  return initial.token
}
