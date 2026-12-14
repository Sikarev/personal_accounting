import { Skeleton, Stack, VisuallyHidden } from '@mantine/core'

import { useT } from '@/shared/i18n'
import classes from './SessionSkeleton.module.css'

/** Пока неизвестно, вошёл ли пользователь: скелетон, а не спиннер (ux.md, раздел 4). */
export function SessionSkeleton() {
  const t = useT()
  return (
    <main className={classes.skeleton} aria-busy="true">
      <div role="status">
        <VisuallyHidden>{t.common.loading}</VisuallyHidden>
      </div>
      <Stack gap="lg" className={classes.skeletonColumn} aria-hidden>
        <Skeleton className={classes.skeletonTitle} radius="sm" />
        <Skeleton className={classes.skeletonCard} radius="lg" />
        <Skeleton className={classes.skeletonCardSmall} radius="lg" />
      </Stack>
    </main>
  )
}
