import type { ReactNode } from 'react'

import classes from '../ReportsPage.module.css'

/**
 * Обёртка показанного отчёта: устаревший (пока грузится отчёт по новым фильтрам) приглушён
 * и инертен — ссылки и график не ведут по прежним данным.
 */
export function ReportFrame({ stale, children }: { stale: boolean; children: ReactNode }) {
  return (
    <div className={classes.stack} data-stale={stale || undefined} inert={stale}>
      {children}
    </div>
  )
}
