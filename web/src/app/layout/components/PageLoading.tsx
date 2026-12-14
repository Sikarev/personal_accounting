import { Skeleton, Stack, VisuallyHidden } from '@mantine/core'

import { useT } from '@/shared/i18n'
import { useDelayedLoading } from '@/shared/lib/useDelayedLoading'
import classes from './PageLoading.module.css'

/** Скелетон страницы: заголовок и несколько строк — общий для любого экрана. */
export function PageLoading() {
  const t = useT()
  const show = useDelayedLoading(true)
  if (!show) return null
  return (
    <div role="status" aria-live="polite">
      <VisuallyHidden>{t.common.loading}</VisuallyHidden>
      <Stack gap="md" aria-hidden>
        <Skeleton className={classes.title} radius="sm" />
        <Skeleton className={classes.block} radius="lg" />
      </Stack>
    </div>
  )
}
