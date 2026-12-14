import { useState } from 'react'

import type { ListTransactionsParams } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { formatCount } from '@/shared/lib/plural'
import type { useFeedData } from './useFeedData'

/**
 * Объявление для экранного диктора. Лента меняется без перехода: после смены фильтра —
 * «Лента обновлена», после подгрузки — «Загружено ещё N». Первая загрузка не объявляется:
 * её видно по самому экрану. Считается при рендере по готовым данным (не по
 * `placeholderData` прежнего фильтра).
 */
export function useFeedAnnouncement(
  feed: ReturnType<typeof useFeedData>['feed'],
  params: ListTransactionsParams,
): string {
  const t = useT()
  const pages = feed.data?.pages
  const pageCount = pages?.length ?? 0
  const loadedKey = feed.data && !feed.isPlaceholderData ? JSON.stringify(params) : null
  const [announced, setAnnounced] = useState({ key: loadedKey, pages: pageCount, message: '' })
  if (loadedKey !== null && (loadedKey !== announced.key || pageCount !== announced.pages)) {
    let message = announced.message
    if (announced.key !== null && loadedKey !== announced.key) {
      message = t.feed.updated
    } else if (loadedKey === announced.key && pageCount > announced.pages) {
      message = t.feed.loadedMore(formatCount(pages!.at(-1)!.items.length, t.feed.operations))
    }
    setAnnounced({ key: loadedKey, pages: pageCount, message })
  }
  return announced.message
}
