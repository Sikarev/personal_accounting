import { Button, Stack, TextInput } from '@mantine/core'
import { useState, type Ref } from 'react'

import { useRequestEmailChange } from '@/shared/api'
import { useT, type Messages } from '@/shared/i18n'
import { submitErrorState } from '@/shared/lib/submitErrorState'
import { useFormState, type FormErrors } from '@/shared/lib/useFormState'
import { PasswordField, SubmitForm } from '@/shared/ui'

const EMAIL_MAX = 254

type Values = { email: string; password: string }

function validate(v: Values, t: Messages): FormErrors {
  const errors: FormErrors = {}
  const email = v.email.trim()
  if (!email) errors.email = t.profile.email.emailRequired
  else if (!/^[^\s@]+@[^\s@]+$/.test(email)) errors.email = t.auth.validation.emailInvalid
  if (!v.password) errors.password = t.auth.validation.passwordRequired
  return errors
}

export function EmailChangeForm({
  fieldRef,
  onSent,
  onCancel,
}: {
  fieldRef: Ref<HTMLInputElement>
  onSent: (email: string) => void
  onCancel: () => void
}) {
  const t = useT()
  const form = useFormState<Values>({ email: '', password: '' })
  const [formError, setFormError] = useState<{ text: string; retryable: boolean } | null>(null)
  // gcTime: 0 — пароль из variables не остаётся в кэше мутаций после закрытия формы.
  const request = useRequestEmailChange({ mutation: { gcTime: 0 } })

  const submit = () => {
    const errors = validate(form.values, t)
    form.showErrors(errors)
    setFormError(null)
    if (Object.keys(errors).length > 0) return
    const email = form.values.email.trim()
    request.mutate(
      { data: { email, password: form.values.password } },
      {
        onSuccess: () => onSent(email),
        onError: (error) => {
          const state = submitErrorState(error, t, ['email', 'password'], {
            email: {
              required: t.profile.email.emailRequired,
              invalid_format: t.auth.validation.emailInvalid,
            },
            password: { required: t.auth.validation.passwordRequired },
          })
          form.showErrors(state.fieldErrors)
          setFormError(
            state.formError ? { text: state.formError, retryable: state.retryable } : null,
          )
        },
      },
    )
  }

  return (
    <Stack gap="sm">
      <SubmitForm
        onSubmit={submit}
        errorsShown={form.errorsShown}
        error={formError?.text ?? null}
        retryable={formError?.retryable}
        submitLabel={t.profile.email.submit}
        pending={request.isPending}
      >
        <TextInput
          ref={fieldRef}
          size="md"
          type="email"
          label={t.profile.email.newEmail}
          autoComplete="email"
          maxLength={EMAIL_MAX}
          value={form.values.email}
          onChange={(e) => form.setValue('email', e.currentTarget.value)}
          error={form.errors.email}
        />
        <PasswordField
          label={t.profile.email.password}
          description={t.profile.email.passwordHint}
          autoComplete="current-password"
          maxLength={128}
          value={form.values.password}
          onChange={(e) => form.setValue('password', e.currentTarget.value)}
          error={form.errors.password}
        />
      </SubmitForm>
      <Button variant="subtle" size="md" fullWidth onClick={onCancel}>
        {t.profile.email.cancel}
      </Button>
    </Stack>
  )
}
