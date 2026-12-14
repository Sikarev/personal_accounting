import { Alert, Stack } from '@mantine/core'
import { IconAlertCircle, IconUserPlus } from '@tabler/icons-react'
import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'

import {
  ApiError,
  getGetMeQueryKey,
  getListFamilyInvitesQueryKey,
  useCreateFamilyInvite,
  type FamilyInviteCreated,
  type MeUser,
} from '@/shared/api'
import { useT } from '@/shared/i18n'
import { useMobileLayout } from '@/shared/lib/useMobileLayout'
import { BusyButton } from '@/shared/ui'
import { icons } from '@/theme'
import { SettingsSection } from '../../../ui/components/SettingsSection'
import { familyErrorText, refreshRoleIfNotOwner } from '../../model/familyErrors'
import { ActiveInvites } from './ActiveInvites'
import { CreatedLink } from './CreatedLink'
import { VerifyEmailNotice } from './VerifyEmailNotice'
import common from '../family.module.css'

/**
 * Приглашения (только владелец): создать ссылку, показать её один раз (API больше её
 * не отдаёт) с «Скопировать» и «Поделиться», список действующих с «Отозвать».
 *
 * Создавать можно только с подтверждённым e-mail (403 `email_not_verified`) — об этом
 * предупреждаем заранее по `/me`, а не после нажатия.
 */
export function InvitesSection({ user }: { user: MeUser }) {
  const t = useT()
  const mobile = useMobileLayout()
  const queryClient = useQueryClient()
  const [created, setCreated] = useState<FamilyInviteCreated | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Сервер ответил 403 `email_not_verified`, а в `/me` из кэша адрес ещё подтверждён
  // (например, адрес только что сменили в другой вкладке): показываем то же объяснение.
  const [unverified, setUnverified] = useState(false)
  const createButtonRef = useRef<HTMLButtonElement>(null)
  const create = useCreateFamilyInvite()

  const submit = () => {
    setError(null)
    return create.mutateAsync(undefined, {
      onSuccess: (invite) => {
        setCreated(invite)
        void queryClient.invalidateQueries({ queryKey: getListFamilyInvitesQueryKey() })
      },
      onError: (e) => {
        if (e instanceof ApiError && e.code === 'email_not_verified') {
          setUnverified(true)
          void queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() })
          return
        }
        setError(familyErrorText(e, t, 'invite'))
        refreshRoleIfNotOwner(e, queryClient)
      },
    })
  }

  const needsVerification = !user.emailVerified || unverified

  return (
    <SettingsSection title={t.family.invites.title} description={t.family.invites.description}>
      {needsVerification ? (
        <VerifyEmailNotice email={user.email} />
      ) : (
        <Stack gap="md" align="flex-start">
          <BusyButton
            ref={createButtonRef}
            size="md"
            // На телефоне — во всю ширину и без иконки: при крупном шрифте иконка отнимала
            // место у подписи, и она обрезалась (техдолг №24, как в «Данных»).
            fullWidth={mobile}
            leftSection={
              mobile ? undefined : <IconUserPlus size={icons.size.md} stroke={icons.stroke} />
            }
            onClick={submit}
          >
            {t.family.invites.create}
          </BusyButton>
          {error && (
            <Alert
              color="red"
              variant="light"
              role="alert"
              className={common.fullWidth}
              icon={<IconAlertCircle size={icons.size.md} stroke={icons.stroke} />}
            >
              {error}
            </Alert>
          )}
          {created && <CreatedLink key={created.id} invite={created} />}
        </Stack>
      )}
      <ActiveInvites
        onRevoked={(id) => {
          // Отозвали только что созданную — её ссылка больше не работает, прячем.
          if (created?.id === id) setCreated(null)
          // Строки с кнопкой больше нет: фокус — на «Пригласить».
          createButtonRef.current?.focus()
        }}
      />
    </SettingsSection>
  )
}
