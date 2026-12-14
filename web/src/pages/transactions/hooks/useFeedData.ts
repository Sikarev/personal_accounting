import { keepPreviousData } from '@tanstack/react-query'
import { useMemo } from 'react'

import { groupByDay, mergeDays } from '@/entities/transaction/model/transactionFeed'
import {
  useGetTransactionsSummary,
  useListAccounts,
  useListCategories,
  useListTransactionsInfinite,
  type ListTransactionsParams,
} from '@/shared/api'

/** Запросы ленты: страницы операций, итоги выборки, счета и категории для подписей. */
export function useFeedData(params: ListTransactionsParams) {
  const feed = useListTransactionsInfinite(params, {
    query: {
      initialPageParam: undefined,
      getNextPageParam: (last) => last.nextCursor,
      // Пока грузится лента с новым фильтром, на экране остаётся прежняя — без мигания.
      placeholderData: keepPreviousData,
    },
  })
  const summary = useGetTransactionsSummary(params, {
    query: { placeholderData: keepPreviousData },
  })
  const accountsQuery = useListAccounts()
  const categoriesQuery = useListCategories()

  // Архивные счета и категории тоже: старая операция может быть на архивном счёте.
  const accounts = useMemo(() => accountsQuery.data?.items ?? [], [accountsQuery.data])
  const categoryList = useMemo(() => categoriesQuery.data?.items ?? [], [categoriesQuery.data])
  const accountNames = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts])
  const categories = useMemo(() => new Map(categoryList.map((c) => [c.id, c])), [categoryList])

  const pages = feed.data?.pages
  const items = useMemo(() => pages?.flatMap((p) => p.items) ?? [], [pages])
  const groups = useMemo(() => groupByDay(items, mergeDays(pages ?? [])), [items, pages])

  const isPending = feed.isPending || accountsQuery.isPending || categoriesQuery.isPending
  const failed = [feed, accountsQuery, categoriesQuery].filter((q) => q.isError && !q.data)

  return {
    feed,
    summary,
    pages,
    items,
    groups,
    accounts,
    accountNames,
    categoryList,
    categories,
    isPending,
    /** Запросы, без которых ленту не показать: ошибка и данных нет. */
    failed,
  }
}
