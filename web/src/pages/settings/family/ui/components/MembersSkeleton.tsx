import { Skeleton, Stack, VisuallyHidden } from '@mantine/core'

import { useT } from '@/shared/i18n'
import classes from '../family.module.css'

export function MembersSkeleton() {
  const t = useT()
  return (
    <div aria-busy="true">
      <div role="status">
        <VisuallyHidden>{t.common.loading}</VisuallyHidden>
      </div>
      <Stack gap="md" aria-hidden>
        {[0, 1].map((i) => (
          <Skeleton key={i} className={classes.skeletonRow} radius="md" />
        ))}
      </Stack>
    </div>
  )
}
