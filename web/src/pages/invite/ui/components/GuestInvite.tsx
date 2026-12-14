import { Button, Stack } from '@mantine/core'
import { Link } from 'react-router'

import { inviteAuthSearch, paths } from '@/app/navigation'
import { timezoneOf } from '@/features/auth/session'
import type { InvitePreview } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { InviteSummary } from './InviteSummary'

/** Приглашение для гостя: зарегистрироваться сразу в семью или войти и вернуться сюда. */
export function GuestInvite({ preview }: { preview: InvitePreview }) {
  const t = useT()
  return (
    <InviteSummary preview={preview} timezone={timezoneOf(undefined)}>
      <Stack gap="sm">
        <Button
          component={Link}
          to={{ pathname: paths.register, search: inviteAuthSearch }}
          size="md"
          fullWidth
        >
          {t.invite.register}
        </Button>
        <Button
          component={Link}
          to={{ pathname: paths.login, search: inviteAuthSearch }}
          variant="default"
          size="md"
          fullWidth
        >
          {t.invite.haveAccount}
        </Button>
      </Stack>
    </InviteSummary>
  )
}
