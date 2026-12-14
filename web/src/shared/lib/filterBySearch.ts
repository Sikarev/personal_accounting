import type { ComboboxItem, OptionsFilter } from '@mantine/core'

import { matchesSearch } from './search'

/** Поиск по подписи без учёта регистра и «ё/е», как в выборе категории. */
export const filterBySearch: OptionsFilter = ({ options, search }) =>
  options
    .map((o) =>
      'group' in o
        ? { ...o, items: o.items.filter((item) => matchesSearch(item.label, search)) }
        : o,
    )
    .filter((o) =>
      'group' in o ? o.items.length > 0 : matchesSearch((o as ComboboxItem).label, search),
    )
