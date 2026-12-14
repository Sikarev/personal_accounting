import { Button, Stack } from '@mantine/core'
import { useState, type Ref } from 'react'

import { useChangePassword } from '@/shared/api'
import { useT, type Messages } from '@/shared/i18n'
import { submitErrorState } from '@/shared/lib/submitErrorState'
import { useFormState, type FormErrors } from '@/shared/lib/useFormState'
import { PasswordField, SubmitForm } from '@/shared/ui'

const MIN_PASSWORD = 8
const MAX_PASSWORD = 128

type Values = { currentPassword: string; newPassword: string }

function validate(v: Values, t: Messages): FormErrors {
  const errors: FormErrors = {}
  if (!v.currentPassword) errors.currentPassword = t.auth.validation.passwordRequired
  if (!v.newPassword) errors.newPassword = t.auth.validation.passwordRequired
  else if (v.newPassword.length < MIN_PASSWORD) {
    errors.newPassword = t.auth.validation.passwordTooShort
  }
  return errors
}

export function PasswordChangeForm({
  fieldRef,
  onChanged,
  onCancel,
}: {
  fieldRef: Ref<HTMLInputElement>
  onChanged: () => void
  onCancel: () => void
}) {
  const t = useT()
  const form = useFormState<Values>({ currentPassword: '', newPassword: '' })
  const [formError, setFormError] = useState<{ text: string; retryable: boolean } | null>(null)
  // gcTime: 0 — пароль из variables не остаётся в кэше мутаций после закрытия формы.
  const change = useChangePassword({ mutation: { gcTime: 0 } })

  const submit = () => {
    const errors = validate(form.values, t)
    form.showErrors(errors)
    setFormError(null)
    if (Object.keys(errors).length > 0) return
    change.mutate(
      { data: form.values },
      {
        onSuccess: onChanged,
        onError: (error) => {
          const state = submitErrorState(error, t, ['currentPassword', 'newPassword'], {
            currentPassword: { required: t.auth.validation.passwordRequired },
            newPassword: {
              required: t.auth.validation.passwordRequired,
              too_short: t.auth.validation.passwordTooShort,
              too_long: t.auth.validation.passwordTooLong,
            },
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
        submitLabel={t.profile.password.submit}
        pending={change.isPending}
      >
        <PasswordField
          ref={fieldRef}
          label={t.profile.password.current}
          autoComplete="current-password"
          maxLength={MAX_PASSWORD}
          value={form.values.currentPassword}
          onChange={(e) => form.setValue('currentPassword', e.currentTarget.value)}
          error={form.errors.currentPassword}
        />
        <PasswordField
          label={t.profile.password.next}
          description={t.auth.fields.passwordHint}
          autoComplete="new-password"
          maxLength={MAX_PASSWORD}
          value={form.values.newPassword}
          onChange={(e) => form.setValue('newPassword', e.currentTarget.value)}
          error={form.errors.newPassword}
        />
      </SubmitForm>
      <Button variant="subtle" size="md" fullWidth onClick={onCancel}>
        {t.profile.password.cancel}
      </Button>
    </Stack>
  )
}
