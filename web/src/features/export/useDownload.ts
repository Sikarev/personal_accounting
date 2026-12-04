import { notifications } from '@mantine/notifications'
import { useMutation } from '@tanstack/react-query'
import { useCallback, useRef } from 'react'

import { downloadFile, isUnauthorizedError } from '../../shared/api'
import { useT } from '../../shared/i18n'
import { useDelayedLoading } from '../../shared/lib/useDelayedLoading'
import { downloadErrorText } from './downloadError'

type DownloadRequest = {
  /** Адрес из сгенерированного `get…Url(params)`. */
  url: string
  /** Имя файла, если сервер не прислал `Content-Disposition`. */
  fallbackName: string
}

/**
 * Скачать файл из API по кнопке (экспорт в ленте, «Настройки → Данные», дальше — профиль).
 *
 * Запрос — мутация, а не обычный вызов: так 401 доходит до `MutationCache` и срабатывает общая
 * реакция на истёкшую сессию (переход на вход, `handleUnauthorized`). Прочие ошибки — тостом
 * (`downloadErrorText`). Успех — тихий: браузер сам показывает скачанный файл.
 *
 * Пока выгрузка идёт, повторное нажатие игнорируется (иначе вторая параллельная
 * выгрузка получила бы 429). `loading` — индикатор на кнопке, только если дольше 300 мс.
 * Показывайте его своим `Loader` и `aria-busy`, а не пропом `loading` Mantine: тот делает
 * кнопку `disabled`, и фокус с неё уходит на `body` (см. `DownloadButtonIcon`).
 */
export function useDownload() {
  const t = useT()
  const mutation = useMutation({
    mutationFn: ({ url, fallbackName }: DownloadRequest) => downloadFile(url, { fallbackName }),
    onError: (error) => {
      if (isUnauthorizedError(error)) return
      notifications.show({
        color: 'red',
        // Без `title`: с заголовком Mantine красит текст тоста в gray-6 — ниже AA.
        message: `${t.download.failed}. ${downloadErrorText(error, t)}`,
        closeButtonProps: { 'aria-label': t.common.close },
      })
    },
  })
  const loading = useDelayedLoading(mutation.isPending)
  const { mutate } = mutation

  // Ref, а не `isPending`: двойной щелчок приходит раньше перерисовки с новым состоянием.
  const running = useRef(false)
  const download = useCallback(
    (request: DownloadRequest) => {
      if (running.current) return
      running.current = true
      mutate(request, {
        onSettled: () => {
          running.current = false
        },
      })
    },
    [mutate],
  )

  return { download, loading }
}
