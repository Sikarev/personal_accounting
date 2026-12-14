import { Button, Paper } from '@mantine/core'
import { IconRefresh } from '@tabler/icons-react'

import { useT } from '@/shared/i18n'
import { EmptyState } from '@/shared/ui'

export function LoadError() {
  const t = useT()
  return (
    <Paper withBorder radius="lg" mt="lg">
      <EmptyState
        icon={IconRefresh}
        titleOrder={1}
        title={t.lazyRoute.errorTitle}
        description={t.lazyRoute.errorDescription}
        action={
          <Button variant="light" onClick={() => window.location.reload()}>
            {t.lazyRoute.reload}
          </Button>
        }
      />
    </Paper>
  )
}
