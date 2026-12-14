import { Chip, MultiSelect, Text } from '@mantine/core'
import { useId } from 'react'

import { accountOptions } from '@/entities/account/model/accountOptions'
import { memberOptions } from '@/entities/family/model/memberOptions'
import { FILTER_KINDS, type FeedFilters } from '@/entities/transaction/model/transactionFilters'
import type { Account, Category, TransactionKind } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { filterBySearch } from '@/shared/lib/filterBySearch'
import { PERIOD_PRESETS } from '@/shared/lib/period'
import { PeriodField } from '@/shared/ui'
import { categoryFilterOptions } from '../../model/filterOptions'
import type { SetFilters } from '../../model/types'
import classes from '../TransactionsPage.module.css'

export type FieldsProps = {
  filters: FeedFilters
  onChange: SetFilters
  accounts: readonly Account[]
  categories: readonly Category[]
  today: string
  /**
   * Подписи участников (`memberLabels`) — поле «Чьи операции»; `null` — семья из одного
   * человека, поля нет.
   */
  members: ReadonlyMap<string, string> | null
  /** Поля внутри окна (mobile): выпадающие списки — в портале поверх окна. */
  inSheet?: boolean
}

export function FilterFields({
  filters,
  onChange,
  accounts,
  categories,
  today,
  members,
  inSheet,
}: FieldsProps) {
  const t = useT()
  const kindLabelId = useId()
  const comboboxProps = { withinPortal: inSheet === true }

  return (
    <>
      <PeriodField
        value={filters}
        onChange={onChange}
        today={today}
        presets={PERIOD_PRESETS}
        defaultPreset="all"
      />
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
      <MultiSelect
        size="md"
        label={t.feed.filters.categories}
        data={categoryFilterOptions(categories, t)}
        value={filters.categoryId}
        onChange={(categoryId) => onChange({ categoryId })}
        searchable
        clearable
        filter={filterBySearch}
        nothingFoundMessage={t.feed.filters.nothingFound}
        comboboxProps={comboboxProps}
        clearButtonProps={{ 'aria-label': t.feed.filters.clear(t.feed.filters.categories) }}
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
      <div role="group" aria-labelledby={kindLabelId} className={classes.kinds}>
        {/* Как подписи полей size="md" рядом. */}
        <Text id={kindLabelId} size="md" fw={500} mb="xs">
          {t.feed.filters.kind}
        </Text>
        <Chip.Group
          multiple
          value={filters.kind}
          onChange={(kind) => onChange({ kind: kind as TransactionKind[] })}
        >
          <div className={classes.chips}>
            {FILTER_KINDS.map((kind) => (
              <Chip key={kind} value={kind} size="md" classNames={{ label: classes.chipLabel }}>
                {t.feed.filters.kinds[kind]}
              </Chip>
            ))}
          </div>
        </Chip.Group>
      </div>
    </>
  )
}
