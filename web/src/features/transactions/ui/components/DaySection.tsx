import { memo, useId } from 'react'

import type { DayGroup } from '@/entities/transaction/model/transactionFeed'
import { TransactionDayHeader } from '@/entities/transaction/ui'
import type { TransactionDaysProps } from '../../model/types'
import { DayRow } from './DayRow'
import classes from '../TransactionDays.module.css'

// Группы пересобираются при каждом изменении списка (подгрузка, удаление), но объекты
// операций из кэша те же — поэтому строки мемоизированы по операции, а не по группе.
export const DaySection = memo(function DaySection({
  group,
  today,
  editing,
  headingOrder,
  ...rowProps
}: Omit<TransactionDaysProps, 'groups'> & { group: DayGroup }) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId}>
      <TransactionDayHeader
        id={headingId}
        date={group.date}
        today={today}
        totals={group.totals}
        headingOrder={headingOrder}
      />
      <ul className={classes.rows}>
        {group.items.map((transaction) => (
          <li key={transaction.id}>
            {editing?.id === transaction.id ? (
              editing.form
            ) : (
              <DayRow transaction={transaction} {...rowProps} />
            )}
          </li>
        ))}
      </ul>
    </section>
  )
})
