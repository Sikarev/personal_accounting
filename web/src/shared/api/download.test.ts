import { afterEach, describe, expect, it, vi } from 'vitest'

import { downloadFile, fetchFile, fileNameFromDisposition } from './download'
import { ApiError, NetworkError } from './http'

const fetchMock = vi.fn<typeof fetch>()

vi.stubGlobal('fetch', fetchMock)

afterEach(() => {
  fetchMock.mockReset()
  vi.useRealTimers()
})

/** Ошибка, которую бросил промис. Если не бросил — тест падает. */
async function caught(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise
  } catch (err) {
    return err
  }
  throw new Error('ожидалась ошибка')
}

describe('fileNameFromDisposition', () => {
  it.each([
    ['attachment; filename="operations-2026-11-25.csv"', 'operations-2026-11-25.csv'],
    ['attachment; filename=export-2026-11-25.zip', 'export-2026-11-25.zip'],
    ['attachment;filename="a\\"b.csv"', 'a"b.csv'],
    // filename* важнее filename и понимает кириллицу.
    [
      `attachment; filename="report.csv"; filename*=UTF-8''%D0%BE%D1%82%D1%87%D1%91%D1%82.csv`,
      'отчёт.csv',
    ],
    // Пути и управляющие символы вырезаются: имя приходит из сети.
    ['attachment; filename="../../etc/passwd"', 'passwd'],
    ['attachment; filename="C:\\\\Windows\\\\x.csv"', 'x.csv'],
    ['attachment; filename="a\tb.csv"', 'ab.csv'],
    // Битый filename* — запасной вариант filename.
    [`attachment; filename*=UTF-8''%E0%A4%A; filename="ok.csv"`, 'ok.csv'],
  ])('%s → %s', (header, expected) => {
    expect(fileNameFromDisposition(header)).toBe(expected)
  })

  it.each([
    null,
    undefined,
    '',
    'attachment',
    'inline',
    'attachment; filename=""',
    'attachment; filename="../"',
  ])('нет имени: %s', (header) => {
    expect(fileNameFromDisposition(header)).toBeUndefined()
  })
})

describe('fetchFile', () => {
  it('успех: Blob и имя из Content-Disposition', async () => {
    fetchMock.mockResolvedValue(
      new Response('Дата;Сумма\r\n', {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="operations-2026-11-25.csv"',
        },
      }),
    )
    const file = await fetchFile('/api/v1/export/transactions?kind=expense', {
      fallbackName: 'operations.csv',
    })
    expect(file.fileName).toBe('operations-2026-11-25.csv')
    expect(await file.blob.text()).toBe('Дата;Сумма\r\n')
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/export/transactions?kind=expense', {
      credentials: 'same-origin',
      signal: undefined,
    })
  })

  it('без Content-Disposition — запасное имя', async () => {
    fetchMock.mockResolvedValue(new Response('zip'))
    const file = await fetchFile('/api/v1/export/all', { fallbackName: 'export.zip' })
    expect(file.fileName).toBe('export.zip')
  })

  it('429 → ApiError с retryAfterSeconds, а не файл с JSON', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ status: 429, code: 'too_many_requests' }), {
        status: 429,
        headers: { 'Content-Type': 'application/problem+json', 'Retry-After': '5' },
      }),
    )
    const err = await caught(fetchFile('/x', { fallbackName: 'x.csv' }))
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ status: 429, code: 'too_many_requests', retryAfterSeconds: 5 })
  })

  it('401 → ApiError unauthorized', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ status: 401, code: 'unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/problem+json' },
      }),
    )
    expect(await caught(fetchFile('/x', { fallbackName: 'x.csv' }))).toMatchObject({
      status: 401,
      code: 'unauthorized',
    })
  })

  it('502 от прокси (HTML) → ApiError с неизвестным кодом', async () => {
    fetchMock.mockResolvedValue(
      new Response('<html>Bad Gateway</html>', {
        status: 502,
        headers: { 'Content-Type': 'text/html' },
      }),
    )
    expect(await caught(fetchFile('/x', { fallbackName: 'x.csv' }))).toMatchObject({
      status: 502,
      code: 'unknown',
    })
  })

  it('сеть недоступна → NetworkError', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    expect(await caught(fetchFile('/x', { fallbackName: 'x.csv' }))).toBeInstanceOf(NetworkError)
  })

  it('обрыв посреди файла → NetworkError, а не обрезанный файл', async () => {
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('Дата;'))
        controller.error(new TypeError('network error'))
      },
    })
    fetchMock.mockResolvedValue(new Response(body))
    expect(await caught(fetchFile('/x', { fallbackName: 'x.csv' }))).toBeInstanceOf(NetworkError)
  })

  it('отмена пробрасывается как есть', async () => {
    const controller = new AbortController()
    controller.abort()
    const abort = new DOMException('aborted', 'AbortError')
    fetchMock.mockRejectedValue(abort)
    expect(
      await caught(fetchFile('/x', { fallbackName: 'x.csv', signal: controller.signal })),
    ).toBe(abort)
  })
})

describe('downloadFile', () => {
  it('сохраняет через временную ссылку и отзывает её позже', async () => {
    vi.useFakeTimers()
    const link = { href: '', download: '', hidden: false, click: vi.fn(), remove: vi.fn() }
    const append = vi.fn()
    vi.stubGlobal('document', { createElement: vi.fn(() => link), body: { append } })
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:1')
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    fetchMock.mockResolvedValue(
      new Response('a', { headers: { 'Content-Disposition': 'attachment; filename="f.csv"' } }),
    )
    try {
      expect(await downloadFile('/x', { fallbackName: 'x.csv' })).toBe('f.csv')
      expect(createObjectURL).toHaveBeenCalledOnce()
      expect(link).toMatchObject({ href: 'blob:1', download: 'f.csv' })
      expect(append).toHaveBeenCalledWith(link)
      expect(link.click).toHaveBeenCalledOnce()
      expect(link.remove).toHaveBeenCalledOnce()
      // Не в том же такте: иначе часть браузеров отменила бы загрузку.
      expect(revokeObjectURL).not.toHaveBeenCalled()
      vi.runAllTimers()
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:1')
    } finally {
      vi.unstubAllGlobals()
      vi.stubGlobal('fetch', fetchMock)
      createObjectURL.mockRestore()
      revokeObjectURL.mockRestore()
    }
  })
})
