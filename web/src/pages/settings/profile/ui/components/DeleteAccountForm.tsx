import { Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'

import { resetVerifyBannerDismissal } from '@/features/auth/model/verifyBannerDismissal'
import { ApiError, useDeleteMe } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { forgetAllLinkTokens } from '@/shared/lib/linkToken'
import { submitErrorState } from '@/shared/lib/submitErrorState'
import { useFormState } from '@/shared/lib/useFormState'
import { paths } from '@/shared/navigation/paths'
import { PasswordField, SubmitForm } from '@/shared/ui'
import { FamilyLink } from './FamilyLink'

/**
 * Форма в окне: пароль → `DELETE /me`. После 204 сервер уже стёр cookie — дальше как при
 * выходе: на экран входа (с заменой записи истории — ссылка из открытого окна, см.
 * `ResponsiveSheet`), кэш сбрасывается, тост объясняет, что произошло.
 */
export function DeleteAccountForm() {
  const t = useT()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const form = useFormState({ password: '' })
  const [formError, setFormError] = useState<{
    text: string
    retryable: boolean
    /** Ошибка `owner_must_transfer`: со ссылкой на «Семью», где назначают владельца. */
    toFamily?: boolean
  } | null>(null)
  // gcTime: 0 — пароль из variables не остаётся в кэше мутаций после закрытия формы.
  const remove = useDeleteMe({ mutation: { gcTime: 0 } })

  const submit = () => {
    setFormError(null)
    if (!form.values.password) {
      form.showErrors({ password: t.auth.validation.passwordRequired })
      return
    }
    form.setErrors({})
    remove.mutate(
      { data: { password: form.values.password } },
      {
        onSuccess: () => {
          resetVerifyBannerDismissal()
          forgetAllLinkTokens()
          // Сначала уходим с защищённого экрана, потом чистим кэш — иначе экран успел бы
          // перезапросить данные и получить 401 (как в useLogoutAction).
          void navigate(paths.login, { replace: true })
          queryClient.clear()
          notifications.show({ message: t.profile.delete.deleted, autoClose: 8000 })
        },
        onError: (error) => {
          // 409 owner_must_transfer — текстом над формой (apiErrorText), полей у него нет.
          const state = submitErrorState(error, t, ['password'], {
            password: { required: t.auth.validation.passwordRequired },
          })
          form.showErrors(state.fieldErrors)
          setFormError(
            state.formError
              ? {
                  text: state.formError,
                  retryable: state.retryable,
                  toFamily: error instanceof ApiError && error.code === 'owner_must_transfer',
                }
              : null,
          )
        },
      },
    )
  }

  return (
    <Stack gap="md">
      <Text>{t.profile.delete.sheetText}</Text>
      <SubmitForm
        onSubmit={submit}
        errorsShown={form.errorsShown}
        error={
          formError?.toFamily ? (
            <>
              <Text inherit>{formError.text}</Text>
              <FamilyLink fromSheet />
            </>
          ) : (
            (formError?.text ?? null)
          )
        }
        retryable={formError?.retryable}
        submitLabel={t.profile.delete.submit}
        submitColor="red.9"
        pending={remove.isPending}
      >
        <PasswordField
          label={t.profile.delete.password}
          autoComplete="current-password"
          maxLength={128}
          data-autofocus
          value={form.values.password}
          onChange={(e) => form.setValue('password', e.currentTarget.value)}
          error={form.errors.password}
        />
      </SubmitForm>
    </Stack>
  )
}
