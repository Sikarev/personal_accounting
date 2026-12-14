import { Button, Stack, Text } from '@mantine/core'
import { IconCircleCheck, IconUsers } from '@tabler/icons-react'
import { Link } from 'react-router'

import { timezoneOf } from '@/entities/session/hooks/useTimezone'
import type { InvitePreview, Me } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { paths } from '@/shared/navigation/paths'
import { BusyButton, EmptyState, ResponsiveSheet } from '@/shared/ui'
import { useJoinFamily } from '../../hooks/useJoinFamily'
import { ConfirmDataLoss } from './ConfirmDataLoss'
import { InvalidInvite } from './InvalidInvite'
import { InviteError } from './InviteError'
import { InviteSummary } from './InviteSummary'
import classes from '../invite.module.css'

/** Вошедший пользователь: «Вступить в семью» и отказы сервера (`useJoinFamily`). */
export function SignedInInvite({
  token,
  preview,
  me,
}: {
  token: string
  preview: InvitePreview
  me: Me
}) {
  const t = useT()
  const joining = useJoinFamily(token)

  if (joining.outcome === 'invalid') return <InvalidInvite signedIn />
  if (joining.outcome === 'already') {
    return (
      <EmptyState
        icon={IconCircleCheck}
        titleOrder={1}
        title={t.invite.alreadyMemberTitle}
        description={t.invite.alreadyMemberText}
        action={
          <Button component={Link} to={paths.home} replace variant="light" size="md">
            {t.invite.toHome}
          </Button>
        }
      />
    )
  }
  if (joining.outcome === 'notSole') {
    return (
      <EmptyState
        icon={IconUsers}
        titleOrder={1}
        title={t.invite.notSoleMemberTitle}
        description={t.invite.notSoleMemberText}
        action={
          <Button component={Link} to={paths.settingsFamily} variant="light" size="md">
            {t.invite.toFamily}
          </Button>
        }
      />
    )
  }

  return (
    <InviteSummary preview={preview} timezone={timezoneOf(me)}>
      <Stack gap="md">
        <Text size="sm" ta="center" className={classes.wrap}>
          {t.invite.signedInAs(me.user.name, me.user.email)}
        </Text>
        {joining.error && <InviteError text={joining.error} />}
        <BusyButton size="md" fullWidth onClick={joining.join}>
          {t.invite.accept}
        </BusyButton>
      </Stack>
      <ResponsiveSheet
        opened={joining.confirmOpened}
        onClose={joining.closeConfirm}
        title={t.invite.dataTitle}
        desktopSize="sm"
      >
        <ConfirmDataLoss error={joining.confirmError} onConfirm={joining.joinWithDataLoss} />
      </ResponsiveSheet>
    </InviteSummary>
  )
}
