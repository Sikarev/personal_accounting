import { ApiError } from '@/shared/api'

/** Отказ вступить, который заменяет экран приглашения своим состоянием. */
export type JoinOutcome = 'invalid' | 'already' | 'notSole'

/**
 * Приглашение недействительно: любая ошибка у поля `token` — и `invalid_token`, и неверная
 * длина. Шире, чем `isInvalidTokenError`: там только `invalid_token`.
 */
export function isInvalidInvite(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 422 &&
    !!error.problem?.errors?.some((e) => e?.field === 'token')
  )
}

/** Состояние экрана по ошибке вступления; `null` — обычная ошибка, её можно повторить. */
export function joinOutcome(error: unknown): JoinOutcome | null {
  if (isInvalidInvite(error)) return 'invalid'
  const code = error instanceof ApiError ? error.code : null
  if (code === 'already_member') return 'already'
  if (code === 'not_sole_member') return 'notSole'
  return null
}
