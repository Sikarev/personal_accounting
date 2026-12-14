import { memo } from 'react'

import { transactionTitle } from '@/entities/transaction/model/describeTransaction'
import { TransactionRow } from '@/entities/transaction/ui'
import type { Transaction } from '@/shared/api'
import { useT } from '@/shared/i18n'
import type { TransactionDaysProps } from '../../model/types'
import { RowMenu } from './RowMenu'

/** Строка с меню; перерисовывается, только если изменилась сама операция или справочники. */
export const DayRow = memo(function DayRow({
  transaction,
  accountNames,
  categories,
  currentUserId,
  onAction,
  opensDialog,
}: Omit<TransactionDaysProps, 'groups' | 'today' | 'editing' | 'headingOrder'> & {
  transaction: Transaction
}) {
  const t = useT()
  return (
    <TransactionRow
      transaction={transaction}
      accountNames={accountNames}
      categories={categories}
      currentUserId={currentUserId}
      onActivate={() => onAction('open', transaction)}
      opensDialog={opensDialog}
      actions={
        <RowMenu
          transaction={transaction}
          title={transactionTitle(transaction, { accountNames, categories }, t)}
          onAction={onAction}
        />
      }
    />
  )
})
