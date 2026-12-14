import { notifications } from '@mantine/notifications'
import { useState } from 'react'
import { useSearchParams } from 'react-router'

import { browserTimezone } from '@/entities/session/hooks/useTimezone'
import { useCompleteSignIn } from '@/features/auth/hooks/useCompleteSignIn'
import { useLogin, useRegister } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { forgetLinkToken, readLinkToken } from '@/shared/lib/linkToken'
import { safeNextPath } from '@/shared/lib/safeNext'
import { submitErrorState } from '@/shared/lib/submitErrorState'
import { useFormState } from '@/shared/lib/useFormState'
import { paths } from '@/shared/navigation/paths'
import {
  isInviteError,
  validateAuthForm,
  type AuthFormValues,
  type AuthMode,
} from '../model/authForm'

/** Форма входа и регистрации: значения, ошибки, приглашение из ссылки и отправка. */
export function useAuthForm(mode: AuthMode) {
  const t = useT()
  const [params] = useSearchParams()
  const completeSignIn = useCompleteSignIn()
  const form = useFormState<AuthFormValues>({
    name: '',
    email: '',
    password: '',
    acceptTerms: false,
  })
  const [formError, setFormError] = useState<{
    text: string
    retryable: boolean
    /** Приглашение недействительно: со ссылкой «Зарегистрироваться без приглашения». */
    invite?: boolean
  } | null>(null)

  const login = useLogin()
  const register = useRegister()
  const pending = login.isPending || register.isPending
  const isRegister = mode === 'register'
  // Токен приглашения читается из хранилища один раз: если сервер ответит «недействительно»,
  // токен забывается, а экран остаётся в режиме приглашения со своим сообщением об ошибке.
  const [storedInvite] = useState(() => readLinkToken('invite'))
  const inviteRequested = params.has('invite')
  const inviteToken = (inviteRequested && storedInvite) || null
  // `?invite=1` без токена — вход или регистрацию открыли в другой вкладке, где ссылки-
  // приглашения не открывали. Тогда это обычный вход: `next=/invite` вёл бы на
  // «приглашение недействительно», поэтому он не учитывается.
  const inviteLost = inviteRequested && !inviteToken
  const next = safeNextPath(
    inviteLost ? null : (params.get('next') ?? (inviteToken ? paths.invite : null)),
  )

  const fieldOverrides = {
    email: {
      email_taken: t.auth.validation.emailTaken,
      invalid_format: t.auth.validation.emailInvalid,
      required: t.auth.validation.emailRequired,
    },
    password: {
      too_short: t.auth.validation.passwordTooShort,
      too_long: t.auth.validation.passwordTooLong,
      required: t.auth.validation.passwordRequired,
    },
    name: { required: t.auth.validation.nameRequired },
  }

  const onError = (error: unknown) => {
    if (isRegister && isInviteError(error)) {
      forgetLinkToken('invite')
      form.showErrors({})
      setFormError({ text: t.invite.invalidOnRegister, retryable: false, invite: true })
      return
    }
    const fields = isRegister ? ['name', 'email', 'password'] : ['email', 'password']
    const state = submitErrorState(error, t, fields, fieldOverrides)
    form.showErrors(state.fieldErrors)
    setFormError(state.formError ? { text: state.formError, retryable: state.retryable } : null)
  }

  const submit = () => {
    const errors = validateAuthForm(mode, form.values, t)
    form.showErrors(errors)
    setFormError(null)
    if (Object.keys(errors).length > 0) return

    const { name, email, password } = form.values
    if (isRegister) {
      register.mutate(
        {
          data: {
            name: name.trim(),
            email: email.trim(),
            password,
            timezone: browserTimezone(),
            acceptTerms: true,
            ...(inviteToken ? { inviteToken } : {}),
          },
        },
        {
          onSuccess: (me) => {
            if (!inviteToken) return completeSignIn(me, next)
            forgetLinkToken('invite')
            // По приглашению человек уже в семье: на главную, а не обратно к приглашению.
            completeSignIn(me, paths.home)
            notifications.show({ message: t.invite.joined(me.family.name) })
          },
          onError,
        },
      )
    } else {
      login.mutate(
        { data: { email: email.trim(), password } },
        { onSuccess: (me) => completeSignIn(me, next), onError },
      )
    }
  }

  // Переключение режима сбрасывает ошибки: они относились к другой форме.
  const resetErrors = () => {
    form.setErrors({})
    setFormError(null)
  }

  return {
    form,
    formError,
    /** Снять сообщение над формой, ошибки полей остаются. */
    clearError: () => setFormError(null),
    resetErrors,
    submit,
    pending,
    inviteToken,
    inviteLost,
  }
}
