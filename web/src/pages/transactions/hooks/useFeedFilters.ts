import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'

import {
  filtersToSearchParams,
  parseFilters,
  type FeedFilters,
} from '@/entities/transaction/model/transactionFilters'
import type { SearchState, SetFilters } from '../model/types'

/**
 * Фильтры — в адресе страницы (`?from=…&kind=…`). Меняются с `replace`: фильтр — это вид
 * ленты, а не переход, и «Назад» уводит с экрана, а не перебирает буквы поиска.
 */
function useUrlFilters(): [FeedFilters, SetFilters] {
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = useMemo(() => parseFilters(searchParams), [searchParams])
  const setFilters = useCallback<SetFilters>(
    (patch) =>
      setSearchParams((prev) => filtersToSearchParams({ ...parseFilters(prev), ...patch }), {
        replace: true,
      }),
    [setSearchParams],
  )
  return [filters, setFilters]
}

/**
 * Фильтры ленты и поле поиска: `setFilters` — изменение снаружи поля (чип, «Сбросить»,
 * панель фильтров), `onSearch` — запись набранного в поле.
 */
export function useFeedFilters() {
  const [filters, setUrlFilters] = useUrlFilters()

  // Поиск печатается в поле и уходит в адрес с задержкой (`SearchField`).
  // Если поиск меняется не из поля — чип, «Сбросить», переход по меню «Операции» или
  // «Назад», — поле пересоздаётся (`epoch`) со значением из адреса, иначе в поле осталось бы
  // «кофе» при ленте без поиска. `written` — что поле записало в адрес само: адрес
  // обновляется не мгновенно, и его отставание от поля — не «изменение снаружи».
  const [search, setSearch] = useState<SearchState>({ epoch: 0, value: filters.q })
  const [written, setWritten] = useState(filters.q)
  const [urlQ, setUrlQ] = useState(filters.q)
  if (filters.q !== urlQ) {
    setUrlQ(filters.q)
    if (filters.q !== written) {
      setWritten(filters.q)
      setSearch((s) => ({ epoch: s.epoch + 1, value: filters.q }))
    }
  }
  const onSearch = useCallback<SetFilters>(
    (patch) => {
      if (patch.q !== undefined) setWritten(patch.q)
      setUrlFilters(patch)
    },
    [setUrlFilters],
  )
  const setFilters = useCallback<SetFilters>(
    (patch) => {
      if (patch.q !== undefined) {
        const value = patch.q
        setWritten(value)
        setSearch((s) => ({ epoch: s.epoch + 1, value }))
      }
      setUrlFilters(patch)
    },
    [setUrlFilters],
  )

  return { filters, setFilters, search, onSearch }
}
