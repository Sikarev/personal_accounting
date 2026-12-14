import { Alert, Button, Group, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconAlertCircle, IconCircleCheck, IconMailForward } from '@tabler/icons-react'
import { useState } from 'react'

import { apiErrorText, useResendVerificationEmail, type MeUser } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { PendingButton } from '@/shared/ui'
import { icons, semanticColors } from '@/theme'
import { ProfileSection } from '../../../ui/components/SettingsSection'
import { useFocusAfterToggle } from '../../hooks/useFocusAfterToggle'
import { EmailChangeForm } from './EmailChangeForm'
import classes from '../../../ui/profile.module.css'

/**
 * E-mail: текущий адрес и статус подтверждения, смена адреса. Смена — по ссылке из письма
 * на новый адрес (`POST /me/email` → 202); до перехода по ссылке адрес прежний, поэтому
 * после отправки показываем, куда ушло письмо, а адрес в профиле не меняем.
 */
export function EmailSection({
  user,
  passwordChanges = 0,
}: {
  user: MeUser
  /** Счётчик смен пароля: смена пароля отменяет ожидающую смену адреса. */
  passwordChanges?: number
}) {
  const t = useT()
  const [editing, setEditing] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  // Пароль сменили — сервер отменил ожидающую смену адреса, плашка «Письмо отправлено…»
  // больше не верна. Подстройка состояния под пропс прямо в рендере (как в ResponsiveSheet).
  const [seenPasswordChanges, setSeenPasswordChanges] = useState(passwordChanges)
  if (seenPasswordChanges !== passwordChanges) {
    setSeenPasswordChanges(passwordChanges)
    setSentTo(null)
  }
  const { request: requestFocus, fieldRef, toggleRef, resultRef } = useFocusAfterToggle()

  const resend = useResendVerificationEmail({
    mutation: {
      onSuccess: () => notifications.show({ message: t.auth.banner.resent(user.email) }),
      onError: (error) => notifications.show({ color: 'red', message: apiErrorText(error, t) }),
    },
  })

  const open = () => {
    setEditing(true)
    requestFocus('field')
  }
  const close = () => {
    setEditing(false)
    requestFocus('toggle')
  }
  const sent = (email: string) => {
    setEditing(false)
    setSentTo(email)
    requestFocus('result')
  }

  return (
    <ProfileSection title={t.profile.email.title}>
      <Stack gap="xs">
        <Text fw={600} className={classes.wrap}>
          {user.email}
        </Text>
        {user.emailVerified ? (
          <Group gap="xs" wrap="nowrap">
            <IconCircleCheck
              size={icons.size.md}
              stroke={icons.stroke}
              color={semanticColors.income}
              aria-hidden
            />
            <Text size="sm">{t.profile.email.verified}</Text>
          </Group>
        ) : (
          <>
            <Group gap="xs" wrap="nowrap">
              <IconAlertCircle size={icons.size.md} stroke={icons.stroke} aria-hidden />
              <Text size="sm" fw={500}>
                {t.profile.email.notVerified}
              </Text>
            </Group>
            <Text size="sm" c="dimmed">
              {t.profile.email.notVerifiedHint}
            </Text>
            <div>
              <PendingButton
                variant="light"
                size="md"
                pending={resend.isPending}
                onClick={() => resend.mutate()}
              >
                {t.profile.email.resend}
              </PendingButton>
            </div>
          </>
        )}
      </Stack>

      {sentTo && !editing && (
        <Alert
          ref={resultRef}
          tabIndex={-1}
          role="status"
          variant="light"
          title={t.profile.email.sentTitle}
          icon={<IconMailForward size={icons.size.md} stroke={icons.stroke} />}
          className={classes.wrap}
        >
          {t.profile.email.sent(sentTo)}
        </Alert>
      )}

      {editing ? (
        <EmailChangeForm fieldRef={fieldRef} onSent={sent} onCancel={close} />
      ) : (
        <div>
          <Button ref={toggleRef} variant="default" size="md" onClick={open}>
            {t.profile.email.change}
          </Button>
        </div>
      )}
    </ProfileSection>
  )
}
