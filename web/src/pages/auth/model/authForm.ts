import { ApiError } from '@/shared/api'
import type { Messages } from '@/shared/i18n'
import type { FormErrors } from '@/shared/lib/useFormState'

export type AuthMode = 'login' | 'register'

/** Ограничения длины из контракта (`RegisterRequest`): браузер не даст ввести больше. */
export const MAX_LENGTH = { name: 100, email: 254, password: 128 } as const
const MIN_PASSWORD = 8

export type AuthFormValues = { name: string; email: string; password: string; acceptTerms: boolean }

/** Клиентская проверка — только очевидное; остальное проверит сервер. */
export function validateAuthForm(mode: AuthMode, v: AuthFormValues, t: Messages): FormErrors {
  const errors: FormErrors = {}
  if (mode === 'register' && !v.name.trim()) errors.name = t.auth.validation.nameRequired
  if (!v.email.trim()) errors.email = t.auth.validation.emailRequired
  if (!v.password) errors.password = t.auth.validation.passwordRequired
  else if (mode === 'register' && v.password.length < MIN_PASSWORD) {
    errors.password = t.auth.validation.passwordTooShort
  }
  if (mode === 'register' && !v.acceptTerms) errors.acceptTerms = t.auth.validation.consentRequired
  return errors
}

/** Ошибка регистрации из-за приглашения (недействительно, неверной длины). */
export function isInviteError(error: unknown): boolean {
  return (
    error instanceof ApiError && !!error.problem?.errors?.some((e) => e?.field === 'inviteToken')
  )
}
