import { IconInfoCircle } from '@tabler/icons-react'

import { useT } from '@/shared/i18n'
import { EmptyState } from '@/shared/ui'
import classes from '../ReportsPage.module.css'

/** Период длиннее, чем принимает API: объясняем словами, без запроса. */
export function TooLongState() {
  const t = useT()
  return (
    <div className={classes.card}>
      <EmptyState
        icon={IconInfoCircle}
        title={t.reports.tooLong.title}
        description={t.reports.tooLong.description}
      />
    </div>
  )
}
