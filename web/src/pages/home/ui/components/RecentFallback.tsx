import { Title } from '@mantine/core'
import { useId } from 'react'

import { TransactionListSkeleton } from '@/entities/transaction/ui'
import { useT } from '@/shared/i18n'
import { useDelayedLoading } from '@/shared/lib/useDelayedLoading'
import classes from './RecentTransactions.module.css'

/** Пока грузится чанк последних операций: заголовок блока и скелетон (если дольше 300 мс). */
export function RecentFallback() {
  const t = useT()
  const headingId = useId()
  const show = useDelayedLoading(true)
  return (
    <section aria-labelledby={headingId} className={classes.recent}>
      <div className={classes.blockHeader}>
        <Title id={headingId} order={2} size="lg">
          {t.home.recentTitle}
        </Title>
      </div>
      {show && <TransactionListSkeleton groups={2} rowsPerGroup={2} />}
    </section>
  )
}
