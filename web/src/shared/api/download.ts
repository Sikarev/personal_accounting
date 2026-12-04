import { ApiError, NetworkError, toApiError } from './http'

/**
 * Скачивание файла из API (экспорт CSV и zip — docs/api.md → «Экспорт»).
 *
 * Осознанное исключение из правила «запросы — только через сгенерированные хуки» (CLAUDE.md):
 * хуки orval читают ответ мутатором `apiFetch`, а он ждёт JSON. Ссылка `<a download>`
 * тоже не подходит: ошибку (401, 429, обрыв сети) браузер скачал бы файлом с Problem JSON
 * или показал бы невнятной ошибкой загрузки. Поэтому — `fetch` в `Blob`, а ошибки разбираются
 * так же, как в `apiFetch`: `ApiError` (с `retryAfterSeconds`) или `NetworkError`.
 * Адрес — из сгенерированных `get…Url(params)`, так параметры остаются по контракту.
 *
 * 401 здесь не обрабатывается: вызывайте через `useMutation` (см. `features/export`), тогда
 * общая реакция на истёкшую сессию (`createQueryClient({ onUnauthorized })`) сработает сама.
 */

export type DownloadedFile = { blob: Blob; fileName: string }

/**
 * Запросить файл. Имя — из `Content-Disposition`, иначе `fallbackName`.
 * Отмена через `signal` пробрасывается как есть (как в `apiFetch`).
 */
export async function fetchFile(
  url: string,
  { fallbackName, signal }: { fallbackName: string; signal?: AbortSignal },
): Promise<DownloadedFile> {
  let res: Response
  try {
    res = await fetch(url, { credentials: 'same-origin', signal })
  } catch (err) {
    if (signal?.aborted) throw err
    throw new NetworkError({ cause: err })
  }

  const requestId = res.headers.get('X-Request-Id') ?? undefined
  try {
    if (!res.ok) throw toApiError(res, await res.text(), requestId)
    // Тело читается целиком: файл потоковый, и обрыв на середине (сервер так сообщает
    // об ошибке посреди выгрузки) должен стать ошибкой, а не обрезанным файлом.
    const blob = await res.blob()
    return {
      blob,
      fileName: fileNameFromDisposition(res.headers.get('Content-Disposition')) ?? fallbackName,
    }
  } catch (err) {
    if (err instanceof ApiError) throw err
    if (signal?.aborted) throw err
    throw new NetworkError({ cause: err })
  }
}

/**
 * Имя файла из `Content-Disposition` (RFC 6266): `filename*=UTF-8''…` важнее `filename=`.
 * Каталоги и управляющие символы вырезаются — имя приходит из сети. Нет имени — `undefined`.
 */
export function fileNameFromDisposition(header: string | null | undefined): string | undefined {
  if (!header) return undefined

  const extended = /filename\*\s*=\s*([^;]+)/i.exec(header)
  if (extended) {
    // Формат: кодировка'язык'значение-в-процентах. Понимаем только UTF-8 (и ASCII как его часть).
    const match = /^\s*(utf-8|us-ascii)'[^']*'(.+?)\s*$/i.exec(extended[1])
    if (match) {
      try {
        const name = clean(decodeURIComponent(match[2]))
        if (name) return name
      } catch {
        // Битые %-последовательности — пробуем обычный filename.
      }
    }
  }

  // filename="в кавычках, \" — экранированная кавычка" или filename=токен.
  const plain = /(?:^|;)\s*filename\s*=\s*(?:"((?:\\.|[^"\\])*)"|([^;\s]+))/i.exec(header)
  if (!plain) return undefined
  const value = plain[1] !== undefined ? plain[1].replace(/\\(.)/g, '$1') : plain[2]
  return clean(value) || undefined
}

function clean(name: string): string {
  // Последний сегмент пути и без управляющих символов: «../../x.csv» → «x.csv».
  const base = name.split(/[/\\]/).pop() ?? ''
  return [...base]
    .filter((ch) => ch.charCodeAt(0) > 0x1f && ch.charCodeAt(0) !== 0x7f)
    .join('')
    .trim()
}

/**
 * Сколько живёт временная ссылка на файл. Браузеру нужно время, чтобы начать сохранение,
 * а iOS Safari сначала спрашивает «Загрузить / Просмотреть» — пока вопрос висит, ссылка
 * должна жить. 60 с — с запасом (FileSaver.js держит 40 с); память под Blob всё равно
 * освобождается вместе со страницей.
 */
const REVOKE_DELAY_MS = 60_000

/**
 * Отдать файл браузеру на сохранение: временная ссылка `blob:` + `<a download>`.
 * Ссылка отзывается не сразу: в части браузеров (Safari, старый Firefox) отзыв в том же
 * такте, что и `click()`, отменяет загрузку.
 */
export function saveFile({ blob, fileName }: DownloadedFile): void {
  const href = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = href
  link.download = fileName
  link.hidden = true
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(href), REVOKE_DELAY_MS)
}

/** Скачать файл из API и сохранить его: `fetchFile` + `saveFile`. Возвращает имя файла. */
export async function downloadFile(
  url: string,
  options: { fallbackName: string; signal?: AbortSignal },
): Promise<string> {
  const file = await fetchFile(url, options)
  saveFile(file)
  return file.fileName
}
