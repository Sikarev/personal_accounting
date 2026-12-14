import { Paper, Skeleton, Stack, VisuallyHidden } from '@mantine/core'

import { TransactionListSkeleton } from '@/entities/transaction/ui'
import { useT } from '@/shared/i18n'
import { useDelayedLoading } from '@/shared/lib/useDelayedLoading'
import { PageHeader } from '@/shared/ui'
import classes from './HomeSkeleton.module.css'

/**
 * Скелетон главной в форме контента: заголовок, баланс со счетами, последние операции.
 * `delayed` — для Suspense: у него своя задержка в 300 мс, как у запроса (ux.md, раздел 4:
 * быстрый ответ — без мигания).
 */
export function HomeSkeleton({ delayed }: { delayed?: boolean }) {
  const t = useT()
  const show = useDelayedLoading(Boolean(delayed))
  if (delayed && !show) return null
  // Заголовок экрана — сразу текстом, а не полосой: h1 есть и пока данные грузятся
  // (диктор и переход по заголовкам знают, где он), и вёрстка не прыгает после загрузки.
  return (
    <>
      <PageHeader title={t.nav.home} />
      <div role="status" aria-live="polite">
        <VisuallyHidden>{t.common.loading}</VisuallyHidden>
        <Stack gap="lg" aria-hidden>
          <Paper withBorder radius="lg" p="md">
            <Skeleton className={classes.skeletonLabel} radius="sm" />
            <Skeleton className={classes.skeletonBalance} radius="sm" mt="sm" />
            <Stack gap="md" mt="lg">
              {['60%', '45%'].map((width) => (
                <Skeleton key={width} className={classes.skeletonRow} w={width} radius="sm" />
              ))}
            </Stack>
          </Paper>
          <TransactionListSkeleton groups={1} rowsPerGroup={3} />
        </Stack>
      </div>
    </>
  )
}
