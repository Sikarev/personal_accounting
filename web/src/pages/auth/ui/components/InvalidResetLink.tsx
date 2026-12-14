import { Button } from '@mantine/core'
import { IconLinkOff } from '@tabler/icons-react'
import { Link } from 'react-router'

import { useT } from '@/shared/i18n'
import { paths } from '@/shared/navigation/paths'
import { AuthLayout, EmptyState } from '@/shared/ui'

export function InvalidResetLink() {
  const t = useT()
  return (
    <AuthLayout>
      <EmptyState
        icon={IconLinkOff}
        titleOrder={1}
        title={t.auth.reset.invalidTitle}
        description={t.auth.reset.invalidDescription}
        action={
          <Button component={Link} to={paths.forgotPassword} variant="light" size="md">
            {t.auth.reset.requestNew}
          </Button>
        }
      />
    </AuthLayout>
  )
}
