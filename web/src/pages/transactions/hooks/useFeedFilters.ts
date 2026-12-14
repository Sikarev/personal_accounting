import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'

import {
  filtersToSearchParams,
  parseFilters,
  type FeedFilters,
} from '@/entities/transaction/model/transactionFilters'
import type { SetFilters } from '../model/types'

/**
 * Фильтры — в адресе страницы (`?from=…&kind=…`). Меняются с `replace`: фильтр — это вид
 * ленты, а не переход, и «Назад» уводит с экрана, а не перебирает буквы поиска.
 */
export function useFeedFilters(): [FeedFilters, SetFilters] {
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
