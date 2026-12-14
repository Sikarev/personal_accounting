import { IconCloudOff } from '@tabler/icons-react'

import { apiErrorText } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { AuthLayout, EmptyState, PendingButton } from '@/shared/ui'

export function SessionError({
  error,
  onRetry,
  retrying,
}: {
  error: unknown
  onRetry: () => void
  retrying: boolean
}) {
  const t = useT()
  return (
    <AuthLayout>
      <EmptyState
        icon={IconCloudOff}
        titleOrder={1}
        title={t.auth.session.errorTitle}
        description={apiErrorText(error, t)}
        action={
          <PendingButton variant="light" size="md" onClick={onRetry} pending={retrying}>
            {t.errors.retry}
          </PendingButton>
        }
      />
    </AuthLayout>
  )
}
