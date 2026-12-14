import { Button, Paper } from '@mantine/core'
import { IconAdjustmentsHorizontal } from '@tabler/icons-react'
import { useState } from 'react'

import { useT } from '@/shared/i18n'
import { useMobileLayout } from '@/shared/lib/useMobileLayout'
import { ResponsiveSheet } from '@/shared/ui'
import { icons } from '@/theme'
import type { SetFilters, SearchState } from '../../model/types'
import { type FieldsProps, FilterFields } from './FilterFields'
import { SearchField } from './SearchField'
import common from '../transactions.module.css'
import classes from './FeedFilterBar.module.css'

/**
 * Фильтры ленты (requirements 5.8). На desktop — панель над лентой: фильтров немного,
 * и в колонке сбоку строкам ленты осталось бы мало места. На mobile — поиск сверху
 * и кнопка «Фильтры», открывающая остальное в нижней панели.
 *
 * Изменения применяются сразу, без кнопки «Применить»: лента обновляется на глазах,
 * а адрес страницы всегда совпадает с тем, что показано.
 */
export function FeedFilterBar(
  props: Omit<FieldsProps, 'inSheet'> & {
    /** Сколько фильтров задано в панели (без поиска) — число на кнопке «Фильтры». */
    chipCount: number
    search: SearchState
    /** Запись поиска в адрес — без пересоздания поля (в отличие от `onChange`). */
    onSearch: SetFilters
  },
) {
  const t = useT()
  const mobile = useMobileLayout()
  const [opened, setOpened] = useState(false)
  const { chipCount, search, onSearch, ...fields } = props
  const searchField = <SearchField key={search.epoch} initial={search.value} onChange={onSearch} />

  if (!mobile) {
    return (
      <Paper withBorder radius="lg" p="md" component="section" aria-label={t.feed.filters.label}>
        <div className={classes.filterGrid}>
          {searchField}
          <FilterFields {...fields} />
        </div>
      </Paper>
    )
  }

  const filterCount = chipCount
  return (
    <section aria-label={t.feed.filters.label} className={classes.mobileBar}>
      <div className={classes.mobileSearch}>{searchField}</div>
      <Button
        variant="default"
        size="md"
        className={common.touchButton}
        leftSection={<IconAdjustmentsHorizontal size={icons.size.md} stroke={icons.stroke} />}
        onClick={() => setOpened(true)}
      >
        {filterCount > 0 ? t.feed.filters.openWithCount(filterCount) : t.feed.filters.open}
      </Button>
      <ResponsiveSheet
        opened={opened}
        onClose={() => setOpened(false)}
        title={t.feed.filters.title}
        // На всю высоту: выпадающий список внутри панели по высоте содержимого
        // зацикливает пересчёт размеров (техдолг №36).
        fullHeight
      >
        <div className={classes.sheetFields}>
          <FilterFields {...fields} inSheet />
          <Button size="md" fullWidth onClick={() => setOpened(false)}>
            {t.feed.filters.apply}
          </Button>
        </div>
      </ResponsiveSheet>
    </section>
  )
}
