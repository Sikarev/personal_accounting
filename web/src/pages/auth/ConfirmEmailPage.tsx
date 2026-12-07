import { Button } from '@mantine/core'
import { IconCircleCheck, IconCloudOff, IconLinkOff, IconMailCheck } from '@tabler/icons-react'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { Link } from 'react-router'

import { paths } from '../../app/navigation'
import {
  ApiError,
  apiErrorText,
  getGetMeQueryKey,
  useConfirmEmailChange,
  useGetMe,
} from '../../shared/api'
import { useT } from '../../shared/i18n'
import { forgetLinkToken, isInvalidTokenError, useLinkToken } from '../../shared/lib/linkToken'
import { useDelayedLoading } from '../../shared/lib/useDelayedLoading'
import { AuthLayout, EmptyState } from '../../shared/ui'

/** Код нарушения у поля `token` (`invalid_token`, `email_taken`) или `null`. */
function tokenErrorCode(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null
  const found = error.problem?.errors?.find((e) => e?.field === 'token')
  return typeof found?.code === 'string' ? found.code : null
}

/**
 * Подтверждение смены e-mail по ссылке из письма на новый адрес (`/confirm-email#token=…`,
 * старые письма — `?token=…`; токен сразу убирается из адреса, см. `useLinkToken`).
 * Как `/verify-email`: подтверждает сразу при открытии, входа не требует (ссылку могут открыть
 * в другом браузере). API отвечает 204 без тела — новый адрес вошедший пользователь увидит,
 * когда перечитается `/me`.
 */
export function ConfirmEmailPage() {
  const t = useT()
  const token = useLinkToken('confirm-email')
  const queryClient = useQueryClient()
  const me = useGetMe()
  const signedIn = !!me.data

  const confirm = useConfirmEmailChange({
    mutation: {
      onSuccess: async () => {
        // Токен больше не нужен: из адреса он убран ещё при открытии, забываем и копию.
        forgetLinkToken('confirm-email')
        // /me мог ответить раньше подтверждения — со старым адресом. Отменяем такой запрос
        // и перечитываем (см. VerifyEmailPage).
        const queryKey = getGetMeQueryKey()
        await queryClient.cancelQueries({ queryKey })
        void queryClient.invalidateQueries({ queryKey })
      },
      onError: (error) => {
        if (isInvalidTokenError(error)) forgetLinkToken('confirm-email')
      },
    },
  })

  // Ровно один запрос на токен, и в StrictMode (ref переживает повторный запуск эффекта):
  // токен одноразовый, второй запрос получил бы «ссылка недействительна».
  const startedFor = useRef<string | null>(null)
  const { mutate } = confirm
  useEffect(() => {
    if (!token || startedFor.current === token) return
    startedFor.current = token
    mutate({ data: { token } })
  }, [token, mutate])

  const checking = !!token && (confirm.isIdle || confirm.isPending)
  const showChecking = useDelayedLoading(checking)

  const next = signedIn ? (
    <Button component={Link} to={paths.settingsProfile} variant="light" size="md">
      {t.auth.confirmEmail.toProfile}
    </Button>
  ) : (
    <Button component={Link} to={paths.login} variant="light" size="md">
      {t.auth.confirmEmail.toLogin}
    </Button>
  )

  if (confirm.isSuccess) {
    return (
      <AuthLayout>
        <EmptyState
          icon={IconCircleCheck}
          titleOrder={1}
          title={t.auth.confirmEmail.successTitle}
          description={t.auth.confirmEmail.successDescription}
          action={next}
        />
      </AuthLayout>
    )
  }

  if (checking) {
    if (!showChecking) return null
    return (
      <AuthLayout>
        <div role="status">
          <EmptyState
            icon={IconMailCheck}
            titleOrder={1}
            title={t.auth.confirmEmail.checkingTitle}
          />
        </div>
      </AuthLayout>
    )
  }

  const code = tokenErrorCode(confirm.error)
  if (code === 'email_taken') {
    return (
      <AuthLayout>
        <EmptyState
          icon={IconLinkOff}
          titleOrder={1}
          title={t.auth.confirmEmail.takenTitle}
          description={t.auth.confirmEmail.takenDescription}
          action={next}
        />
      </AuthLayout>
    )
  }
  if (!token || code !== null) {
    return (
      <AuthLayout>
        <EmptyState
          icon={IconLinkOff}
          titleOrder={1}
          title={t.auth.confirmEmail.invalidTitle}
          description={t.auth.confirmEmail.invalidDescription}
          action={next}
        />
      </AuthLayout>
    )
  }

  // Сеть, лимит, сервер: ссылка, возможно, в порядке — даём повторить.
  return (
    <AuthLayout>
      <EmptyState
        icon={IconCloudOff}
        titleOrder={1}
        title={t.auth.confirmEmail.errorTitle}
        description={apiErrorText(confirm.error, t)}
        action={
          <Button variant="light" size="md" onClick={() => mutate({ data: { token } })}>
            {t.errors.retry}
          </Button>
        }
      />
    </AuthLayout>
  )
}
