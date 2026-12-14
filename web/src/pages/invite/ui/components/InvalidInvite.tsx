import { Button } from '@mantine/core'
import { IconLinkOff } from '@tabler/icons-react'
import { Link } from 'react-router'

import { useT } from '@/shared/i18n'
import { paths } from '@/shared/navigation/paths'
import { EmptyState } from '@/shared/ui'

/** Приглашение недействительно: использовано, отозвано, истекло или ссылка неполная. */
export function InvalidInvite({ signedIn }: { signedIn: boolean }) {
  const t = useT()
  return (
    <EmptyState
      icon={IconLinkOff}
      titleOrder={1}
      title={t.invite.invalidTitle}
      description={t.invite.invalidDescription}
      action={
        signedIn ? (
          <Button component={Link} to={paths.home} replace variant="light" size="md">
            {t.invite.toHome}
          </Button>
        ) : (
          <Button component={Link} to={paths.login} replace variant="light" size="md">
            {t.auth.verify.toLogin}
          </Button>
        )
      }
    />
  )
}
