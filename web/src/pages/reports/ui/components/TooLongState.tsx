import { IconInfoCircle } from '@tabler/icons-react'

import { useT } from '@/shared/i18n'
import { EmptyState } from '@/shared/ui'
import common from '../reports.module.css'

/** Период длиннее, чем принимает API: объясняем словами, без запроса. */
export function TooLongState() {
  const t = useT()
  return (
    <div className={common.card}>
      <EmptyState
        icon={IconInfoCircle}
        title={t.reports.tooLong.title}
        description={t.reports.tooLong.description}
      />
    </div>
  )
}
