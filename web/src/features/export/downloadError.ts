import { ApiError, apiErrorText, NetworkError } from '../../shared/api'
import type { Messages } from '../../shared/i18n'
import { formatCount } from '../../shared/lib/plural'

/**
 * Текст ошибки скачивания для тоста. 429 у экспорта — это либо уже идущая выгрузка
 * (`Retry-After: 5`), либо лимит полного экспорта (10 в час): различить их по ответу нельзя,
 * поэтому текст называет обе причины и время из `Retry-After` — секундами до минуты,
 * дальше минутами. Нет связи — свой текст, прочее — общий `apiErrorText`.
 */
export function downloadErrorText(error: unknown, t: Messages): string {
  if (error instanceof NetworkError) return t.errors.network
  if (error instanceof ApiError && error.status === 429) {
    const seconds = error.retryAfterSeconds
    if (seconds === undefined) return t.download.busyLater
    if (seconds < 60) return t.download.busy(formatCount(Math.max(1, seconds), t.download.seconds))
    return t.download.busy(formatCount(Math.ceil(seconds / 60), t.errors.minutes))
  }
  return apiErrorText(error, t)
}
