import { Button, Paper } from '@mantine/core'
import { IconAdjustmentsHorizontal } from '@tabler/icons-react'
import { useState } from 'react'

import { useT } from '@/shared/i18n'
import { useMobileLayout } from '@/shared/lib/useMobileLayout'
import { PeriodField, ResponsiveSheet } from '@/shared/ui'
import { icons } from '@/theme'
import { REPORT_FILTERS } from '../../model/focusTargets'
import { REPORT_PRESETS } from '../../model/reportFilters'
import { type ReportFieldsProps, ReportExtraFields } from './ReportExtraFields'
import classes from './ReportFilterBar.module.css'

/**
 * Фильтры отчёта (requirements 5.10): период, счета, участник. Изменения применяются сразу,
 * адрес всегда совпадает с показанным отчётом.
 *
 * Desktop — панель над отчётом, как у ленты. Mobile — период на виду (его меняют чаще
 * всего), счета и участник — в нижней панели по кнопке «Фильтры».
 */
export function ReportFilterBar(props: ReportFieldsProps) {
  const t = useT()
  const mobile = useMobileLayout()
  const [opened, setOpened] = useState(false)
  const { filters, onChange, today } = props

  const period = (
    <PeriodField
      value={filters}
      onChange={onChange}
      today={today}
      presets={REPORT_PRESETS}
      defaultPreset={props.defaultPreset}
      required
    />
  )

  if (!mobile) {
    return (
      <Paper
        withBorder
        radius="lg"
        p="md"
        component="section"
        aria-label={t.reports.filters.label}
        {...{ [REPORT_FILTERS]: true }}
      >
        <div className={classes.filterGrid}>
          {period}
          <ReportExtraFields {...props} />
        </div>
      </Paper>
    )
  }

  const count = filters.accountId.length + filters.authorId.length
  return (
    <section
      aria-label={t.reports.filters.label}
      className={classes.mobileBar}
      {...{ [REPORT_FILTERS]: true }}
    >
      <div className={classes.mobilePeriod}>{period}</div>
      <Button
        variant="default"
        size="md"
        leftSection={<IconAdjustmentsHorizontal size={icons.size.md} stroke={icons.stroke} />}
        onClick={() => setOpened(true)}
      >
        {count > 0 ? t.reports.filters.openWithCount(count) : t.reports.filters.open}
      </Button>
      <ResponsiveSheet
        opened={opened}
        onClose={() => setOpened(false)}
        title={t.reports.filters.title}
        // На всю высоту: выпадающий список внутри панели по высоте содержимого
        // зацикливает пересчёт размеров (техдолг №36).
        fullHeight
      >
        <div className={classes.sheetFields}>
          <ReportExtraFields {...props} inSheet />
          <Button size="md" fullWidth onClick={() => setOpened(false)}>
            {t.reports.filters.apply}
          </Button>
        </div>
      </ResponsiveSheet>
    </section>
  )
}
