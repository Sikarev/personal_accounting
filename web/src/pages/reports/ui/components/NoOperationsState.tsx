import { Button } from '@mantine/core'
import { IconPlus, type Icon } from '@tabler/icons-react'

import { useT } from '@/shared/i18n'
import { EmptyState } from '@/shared/ui'
import { icons } from '@/theme'
import { useQuickAdd } from '@/widgets/quick-add/model/quickAddContext'
import classes from '../ReportsPage.module.css'

/**
 * За период нет операций. С фильтром счетов или участника объясняем ими и предлагаем
 * их сбросить; без фильтров — внести операцию (период и так виден в фильтрах).
 */
export function NoOperationsState({
  icon,
  title,
  filtered,
  onResetFilters,
}: {
  icon: Icon
  title: string
  filtered: boolean
  onResetFilters: () => void
}) {
  const t = useT()
  const quickAdd = useQuickAdd()
  return (
    <div className={classes.card}>
      <EmptyState
        icon={icon}
        title={title}
        description={filtered ? t.reports.empty.filteredDescription : t.reports.empty.description}
        action={
          filtered ? (
            <Button variant="default" size="md" onClick={onResetFilters}>
              {t.reports.empty.resetFilters}
            </Button>
          ) : (
            <Button
              variant="light"
              size="md"
              leftSection={<IconPlus size={icons.size.md} stroke={icons.stroke} />}
              onClick={() => quickAdd.open()}
            >
              {t.nav.addTransaction}
            </Button>
          )
        }
      />
    </div>
  )
}
