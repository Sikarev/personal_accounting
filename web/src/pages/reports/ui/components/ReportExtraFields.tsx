import { MultiSelect } from '@mantine/core'

import { accountOptions } from '@/entities/account/model/accountOptions'
import { memberOptions } from '@/entities/family/model/memberOptions'
import type { Account } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { filterBySearch } from '@/shared/lib/filterBySearch'
import type {
  ReportDefaultPreset,
  ReportFilters,
  ReportFiltersPatch,
} from '../../model/reportFilters'

export type ReportFieldsProps = {
  filters: ReportFilters
  onChange: (patch: ReportFiltersPatch) => void
  accounts: readonly Account[]
  today: string
  /**
   * Подписи участников (`memberLabels`) — фильтр «Чьи операции»; `null` — поля нет
   * (семья из одного человека, вкладка «Баланс»).
   */
  members: ReadonlyMap<string, string> | null
  /** Период вкладки по умолчанию: к нему возвращает крестик чипа периода. */
  defaultPreset: ReportDefaultPreset
}

/** Счета и участники. */
export function ReportExtraFields({
  filters,
  onChange,
  accounts,
  members,
  inSheet,
}: ReportFieldsProps & { inSheet?: boolean }) {
  const t = useT()
  const comboboxProps = { withinPortal: inSheet === true }
  return (
    <>
      <MultiSelect
        size="md"
        label={t.feed.filters.accounts}
        data={accountOptions(accounts, t)}
        value={filters.accountId}
        onChange={(accountId) => onChange({ accountId })}
        searchable
        clearable
        filter={filterBySearch}
        nothingFoundMessage={t.feed.filters.nothingFound}
        comboboxProps={comboboxProps}
        clearButtonProps={{ 'aria-label': t.feed.filters.clear(t.feed.filters.accounts) }}
      />
      {members && (
        <MultiSelect
          size="md"
          label={t.feed.filters.authors}
          data={memberOptions(members, filters.authorId, t)}
          value={filters.authorId}
          onChange={(authorId) => onChange({ authorId })}
          searchable
          clearable
          filter={filterBySearch}
          nothingFoundMessage={t.feed.filters.nothingFound}
          comboboxProps={comboboxProps}
          clearButtonProps={{ 'aria-label': t.feed.filters.clear(t.feed.filters.authors) }}
        />
      )}
    </>
  )
}
