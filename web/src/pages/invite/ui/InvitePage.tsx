import { Button } from '@mantine/core'
import { IconCloudOff, IconMailCheck } from '@tabler/icons-react'
import { useState } from 'react'

import { apiErrorText, useGetMe } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { useLinkToken } from '@/shared/lib/linkToken'
import { useDelayedLoading } from '@/shared/lib/useDelayedLoading'
import { AuthLayout, EmptyState } from '@/shared/ui'
import { useInvitePreview } from '../hooks/useInvitePreview'
import { isInvalidInvite } from '../model/joinOutcome'
import { GuestInvite } from './components/GuestInvite'
import { InvalidInvite } from './components/InvalidInvite'
import { SignedInInvite } from './components/SignedInInvite'

/**
 * Экран ссылки-приглашения (`/invite#token=…`, requirements 5.3, решение Q1). Публичный:
 * его открывают и гость, и вошедший. Токен сразу убирается из адреса и хранится во вкладке
 * (`useLinkToken`): ни на этом экране, ни на входе и регистрации по приглашению его в адресе
 * нет (техдолг №55), а после входа экран берёт его из того же хранилища.
 *
 * Сначала `POST /invites/preview` — в какую семью и кто пригласил (токен в теле, а не
 * в адресе запроса: так он не попадает в логи прокси). Дальше:
 * - гость — «Зарегистрироваться» (сразу в семью) или «У меня есть аккаунт» (после входа —
 *   обратно сюда);
 * - вошедший — «Вступить в семью» (`POST /invites/accept`), с подтверждением, если в его
 *   нынешней семье есть данные.
 * После вступления — главная; сохранённый токен забывается.
 */
export function InvitePage() {
  const t = useT()
  const token = useLinkToken('invite')
  const me = useGetMe()
  const preview = useInvitePreview(token)

  // Вошёл ли пользователь — узнаём один раз. Без данных повторный запрос `/me` (возврат
  // во вкладку) снова переводит его в `pending`: экран не должен мигать «Проверяем…».
  const [meSettled, setMeSettled] = useState(!me.isPending)
  if (!meSettled && !me.isPending) setMeSettled(true)

  const checking = !!token && (preview.pending || !meSettled)
  const showChecking = useDelayedLoading(checking)

  if (!token || isInvalidInvite(preview.error)) {
    return (
      <AuthLayout>
        <InvalidInvite signedIn={!!me.data} />
      </AuthLayout>
    )
  }

  if (checking) {
    if (!showChecking) return null
    return (
      <AuthLayout>
        <div role="status">
          <EmptyState icon={IconMailCheck} titleOrder={1} title={t.invite.checking} />
        </div>
      </AuthLayout>
    )
  }

  if (!preview.data) {
    // Сеть, лимит, сервер: ссылка, возможно, в порядке — даём повторить.
    return (
      <AuthLayout>
        <EmptyState
          icon={IconCloudOff}
          titleOrder={1}
          title={t.invite.errorTitle}
          description={apiErrorText(preview.error, t)}
          action={
            <Button variant="light" size="md" onClick={preview.retry}>
              {t.errors.retry}
            </Button>
          }
        />
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      {me.data ? (
        <SignedInInvite token={token} preview={preview.data} me={me.data} />
      ) : (
        // `/me` ответил 401 (гость) или не ответил вовсе — предлагаем войти или
        // зарегистрироваться: без связи вход сам покажет понятную ошибку.
        <GuestInvite preview={preview.data} />
      )}
    </AuthLayout>
  )
}
