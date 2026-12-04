import { describe, expect, it } from 'vitest'

import { ApiError, NetworkError } from '../../shared/api'
import { ru as t } from '../../shared/i18n/ru'
import { downloadErrorText } from './downloadError'

// formatCount ставит неразрывный пробел между числом и словом.
const text = (error: unknown) => downloadErrorText(error, t).replaceAll(' ', ' ')

const tooMany = (retryAfterSeconds?: number) =>
  new ApiError({ status: 429, code: 'too_many_requests', retryAfterSeconds })

describe('downloadErrorText', () => {
  it('429: время из Retry-After — секундами до минуты, дальше минутами', () => {
    expect(text(tooMany(5))).toBe(
      'Выгрузка уже идёт или их было слишком много. Попробуйте через 5 секунд.',
    )
    expect(text(tooMany(1))).toContain('через 1 секунду.')
    expect(text(tooMany(0))).toContain('через 1 секунду.')
    expect(text(tooMany(60))).toContain('через 1 минуту.')
    expect(text(tooMany(1799))).toContain('через 30 минут.')
    expect(text(tooMany())).toBe(t.download.busyLater)
  })

  it('нет связи', () => {
    expect(downloadErrorText(new NetworkError(), t)).toBe(t.errors.network)
  })

  it('прочее — общий текст по коду', () => {
    expect(downloadErrorText(new ApiError({ status: 500, code: 'internal' }), t)).toBe(
      t.errors.server,
    )
    expect(downloadErrorText(new ApiError({ status: 422, code: 'validation_failed' }), t)).toBe(
      t.errors.validation,
    )
  })
})
