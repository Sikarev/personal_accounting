import { IconAlertCircle } from '@tabler/icons-react'

import { apiErrorText } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { EmptyState, PendingButton } from '@/shared/ui'
import type { FailingQuery } from '../../model/failedQueries'
import classes from '../ReportsPage.module.css'

// Общие блоки вкладок отчётов: состояния «ошибка», «нет операций» и «слишком длинный
// период», предупреждение о валютах без курса, рамка устаревшего отчёта.

/** Отчёт не загрузился: что случилось и «Повторить». */
export function ReportError({ failed }: { failed: readonly FailingQuery[] }) {
  const t = useT()
  return (
    <div className={classes.card}>
      <EmptyState
        icon={IconAlertCircle}
        title={t.reports.loadError}
        description={apiErrorText(failed[0]?.error ?? null, t)}
        action={
          <PendingButton
            variant="default"
            size="md"
            pending={failed.some((q) => q.isFetching)}
            onClick={() => failed.forEach((q) => void q.refetch())}
          >
            {t.errors.retry}
          </PendingButton>
        }
      />
    </div>
  )
}
