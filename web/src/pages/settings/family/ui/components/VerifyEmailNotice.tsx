import { Paper, Stack, Text, Title } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconMailForward } from '@tabler/icons-react'

import { apiErrorText, useResendVerificationEmail } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { BusyButton } from '@/shared/ui'
import { icons } from '@/theme'
import common from '../family.module.css'
import classes from './VerifyEmailNotice.module.css'

/** Неподтверждённый e-mail: почему нельзя приглашать и повторное письмо. */
export function VerifyEmailNotice({ email }: { email: string }) {
  const t = useT()
  const resend = useResendVerificationEmail({
    mutation: {
      onSuccess: () => notifications.show({ message: t.auth.banner.resent(email) }),
      onError: (error) =>
        notifications.show({
          color: 'red',
          message: apiErrorText(error, t),
        }),
    },
  })
  return (
    <Paper withBorder radius="md" p="md" className={classes.notice}>
      <Stack gap="sm" align="flex-start">
        <Title order={3} size="md">
          {t.family.invites.unverifiedTitle}
        </Title>
        <Text className={common.wrap}>{t.family.invites.unverified(email)}</Text>
        <BusyButton
          variant="default"
          size="md"
          leftSection={<IconMailForward size={icons.size.md} stroke={icons.stroke} />}
          onClick={() => resend.mutateAsync()}
        >
          {t.family.invites.resend}
        </BusyButton>
      </Stack>
    </Paper>
  )
}
