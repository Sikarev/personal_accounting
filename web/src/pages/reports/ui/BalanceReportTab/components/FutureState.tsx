import { IconCalendarTime } from '@tabler/icons-react'

import { useT } from '@/shared/i18n'
import { EmptyState } from '@/shared/ui'
import common from '../../reports.module.css'

/** Весь период — в будущем: остатка там ещё нет. */
export function FutureState() {
  const t = useT()
  return (
    <div className={common.card}>
      <EmptyState
        icon={IconCalendarTime}
        title={t.reports.balance.future.title}
        description={t.reports.balance.future.description}
      />
    </div>
  )
}
