import { useMemo } from 'react'
import { Link, useLocation } from 'react-router'

import { useFamilyMembers } from '@/entities/family/hooks/useFamilyMembers'
import { memberLabels } from '@/entities/family/model/memberOptions'
import { useToday } from '@/entities/session/hooks/useTimezone'
import { useGetMe, useListAccounts } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { paths } from '@/shared/navigation/paths'
import { ActiveFilterChips, PageHeader } from '@/shared/ui'
import { useReportFilters } from '../hooks/useReportFilters'
import { REPORT_FILTERS } from '../model/focusTargets'
import {
  DEFAULT_REPORT_PRESET,
  DEFAULT_TREND_PRESET,
  reportFilterChips,
  type ReportDefaultPreset,
} from '../model/reportFilters'
import { BalanceReportTab } from './BalanceReportTab/BalanceReportTab'
import { CategoryReportTab } from './CategoryReportTab/CategoryReportTab'
import { ReportFilterBar } from './components/ReportFilterBar'
import { MonthlyReportTab } from './MonthlyReportTab/MonthlyReportTab'
import common from './reports.module.css'
import classes from './ReportsPage.module.css'

export type ReportTab = 'categories' | 'monthly' | 'balance'

const TABS: { tab: ReportTab; to: string }[] = [
  { tab: 'categories', to: paths.reportsCategories },
  { tab: 'monthly', to: paths.reportsMonthly },
  { tab: 'balance', to: paths.reportsBalance },
]

/** Период по умолчанию: по категориям — текущий месяц, тренды — 12 месяцев. */
const DEFAULT_PRESETS: Record<ReportTab, ReportDefaultPreset> = {
  categories: DEFAULT_REPORT_PRESET,
  monthly: DEFAULT_TREND_PRESET,
  balance: DEFAULT_TREND_PRESET,
}

/**
 * Экран «Отчёты» (requirements 5.10, ux.md «Отчёты»): вкладки-ссылки «По категориям»,
 * «По месяцам», «Баланс» (фильтры из адреса переносятся между ними), фильтры периода, счетов
 * и участника, под ними — отчёт вкладки. Грузится лениво вместе с библиотекой графиков.
 */
export function ReportsPage({ tab }: { tab: ReportTab }) {
  const t = useT()
  const today = useToday()
  const { search } = useLocation()
  const me = useGetMe()
  const accountsQuery = useListAccounts()
  const defaultPreset = DEFAULT_PRESETS[tab]
  const [urlFilters, setFilters] = useReportFilters(today, defaultPreset)

  // Фильтр «участник» — только в семье из нескольких человек. Без поля фильтр из адреса
  // не применяется: отчёт молча показывал бы не всё. У баланса участника нет вовсе:
  // у остатка нет автора (API его не принимает); в адресе он остаётся для других вкладок.
  const family = useFamilyMembers()
  const withAuthors = family.inFamily && tab !== 'balance'
  const filters = useMemo(
    () => (withAuthors ? urlFilters : { ...urlFilters, authorId: [] }),
    [urlFilters, withAuthors],
  )
  const user = me.data?.user
  const members = useMemo(() => memberLabels(family.members, user, t), [family.members, user, t])
  const accounts = useMemo(() => accountsQuery.data?.items ?? [], [accountsQuery.data])
  const accountNames = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts])
  const chips = reportFilterChips(
    filters,
    { accountNames, today, memberLabels: members, defaultPreset },
    t,
  )
  const resetFilters = () => setFilters({ from: null, to: null, accountId: [], authorId: [] })
  // Пустой отчёт объясняется счетами и участником; период и так виден в фильтрах.
  const filtered = filters.accountId.length > 0 || filters.authorId.length > 0
  const resetExtraFilters = () => setFilters({ accountId: [], authorId: [] })

  return (
    <>
      <PageHeader title={t.nav.reports} />
      <div className={common.stack}>
        <nav aria-label={t.reports.tabsLabel} className={classes.tabs}>
          {TABS.map((item) => (
            <Link
              key={item.tab}
              // Фильтры (параметры адреса) переходят на другую вкладку вместе с пользователем.
              to={{ pathname: item.to, search }}
              className={classes.tab}
              data-active={item.tab === tab || undefined}
              aria-current={item.tab === tab ? 'page' : undefined}
            >
              {t.reports.tabs[item.tab]}
            </Link>
          ))}
        </nav>

        <ReportFilterBar
          filters={filters}
          onChange={setFilters}
          accounts={accounts}
          today={today}
          members={withAuthors ? members : null}
          defaultPreset={defaultPreset}
        />
        <ActiveFilterChips
          chips={chips}
          onRemove={setFilters}
          onReset={resetFilters}
          fallbackFocus={`[${REPORT_FILTERS}] select`}
        />
        {tab === 'categories' && (
          <CategoryReportTab
            filters={filters}
            onChange={setFilters}
            today={today}
            filtered={filtered}
            onResetFilters={resetExtraFilters}
          />
        )}
        {tab === 'monthly' && (
          <MonthlyReportTab
            filters={filters}
            today={today}
            filtered={filtered}
            onResetFilters={resetExtraFilters}
          />
        )}
        {tab === 'balance' && (
          <BalanceReportTab filters={filters} today={today} accountsQuery={accountsQuery} />
        )}
      </div>
    </>
  )
}
