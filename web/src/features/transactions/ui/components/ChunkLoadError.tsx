import { Button } from '@mantine/core'
import { IconRefresh } from '@tabler/icons-react'

import { useT } from '@/shared/i18n'
import { EmptyState } from '@/shared/ui'

export function ChunkLoadError() {
  const t = useT()
  return (
    <EmptyState
      icon={IconRefresh}
      titleOrder={3}
      title={t.lazyRoute.errorTitle}
      description={t.lazyRoute.errorDescription}
      action={
        <Button variant="light" size="md" onClick={() => window.location.reload()}>
          {t.lazyRoute.reload}
        </Button>
      }
    />
  )
}
