import { memo } from 'react'

import type { TransactionDaysProps } from '../model/types'
import { DaySection } from './components/DaySection'
import classes from './TransactionDays.module.css'

/**
 * Операции по дням: заголовок дня с итогом и строки с меню «Изменить / Дублировать /
 * Удалить». Общие для ленты «Операции» и последних операций на главной.
 *
 * Мемоизированы: в ленте при вводе в поиск адрес меняется на каждую букву, а список
 * перерисовывается, только когда пришли данные.
 */
export const TransactionDays = memo(function TransactionDays({
  groups,
  ...rest
}: TransactionDaysProps) {
  return (
    <div className={classes.days}>
      {groups.map((group) => (
        <DaySection key={group.date} group={group} {...rest} />
      ))}
    </div>
  )
})
