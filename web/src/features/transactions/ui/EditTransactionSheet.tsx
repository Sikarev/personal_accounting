import { lazy, Suspense } from 'react'

import type { Transaction } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { ResponsiveSheet } from '@/shared/ui'
import type { EditSheetState } from '../hooks/useEditSheet'
import { ChunkLoadBoundary } from './ChunkLoadBoundary'
import { TransactionFormSkeleton } from './TransactionFormSkeleton'

// Форма правки тянет общую форму операции с пикерами — отдельным чанком (тем же, что
// у быстрого ввода): главная грузится сразу, и форма не должна попасть в первую загрузку.
const EditTransaction = lazy(() =>
  import('./EditTransaction').then((m) => ({ default: m.EditTransaction })),
)

type EditTransactionSheetProps = {
  sheet: EditSheetState
  /** Открытая операция — из текущего списка экрана (`sheet.editingId`); пропала — окно пустое. */
  transaction: Transaction | undefined
  /** Подпись операции («Продукты › Молочное») — для имени области правки. */
  title: string
  /** Сервер сохранил правку: строка в списках и тост (`useTransactionActions().edited`). */
  onEdited: (saved: Transaction) => void
  /** «Удалить»: строка уходит — фокус ставит экран (окно его не возвращает). */
  onDelete: (transaction: Transaction) => void
  /** «Дублировать»: вызывается, когда окно уже закрылось, — открыть быстрый ввод с образцом. */
  onDuplicate: (transaction: Transaction) => void
}

/**
 * Окно правки операции (`ResponsiveSheet`: на телефоне — снизу, на desktop — модалка)
 * с общей формой и действиями «Дублировать» и «Удалить». Общее для ленты (на mobile)
 * и последних операций на главной.
 *
 * «Дублировать» (`onDuplicate`) — после того как окно правки закрылось
 * и ушло из истории «Назад»: быстрый ввод, открытый раньше, встал бы поверх уходящей записи.
 */
export function EditTransactionSheet({
  sheet,
  transaction,
  title,
  onEdited,
  onDelete,
  onDuplicate,
}: EditTransactionSheetProps) {
  const t = useT()
  return (
    <ResponsiveSheet
      opened={sheet.opened}
      onClose={sheet.close}
      title={t.feed.edit.title}
      fullHeight
      returnFocus={sheet.returnFocus}
      onExitTransitionEnd={sheet.exited}
      onHistoryReleased={sheet.historyReleased}
    >
      {transaction && (
        <ChunkLoadBoundary>
          <Suspense fallback={<TransactionFormSkeleton />}>
            <EditTransaction
              transaction={transaction}
              title={title}
              onSaved={(saved) => {
                onEdited(saved)
                sheet.close()
              }}
              onClose={sheet.close}
              onAction={(action, target) => {
                if (action === 'delete') {
                  sheet.closeForRemoval()
                  onDelete(target)
                } else {
                  sheet.closeThen(() => onDuplicate(target))
                }
              }}
            />
          </Suspense>
        </ChunkLoadBoundary>
      )}
    </ResponsiveSheet>
  )
}
