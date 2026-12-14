import { useEffect, useRef } from 'react'

import { usePreviewInvite } from '@/shared/api'
import { forgetLinkToken, isInvalidTokenError } from '@/shared/lib/linkToken'

/** Просмотр приглашения: запрос при открытии экрана, `retry` — повтор после ошибки. */
export function useInvitePreview(token: string) {
  const preview = usePreviewInvite({
    mutation: {
      onError: (error) => {
        if (isInvalidTokenError(error)) forgetLinkToken('invite')
      },
    },
  })

  // Один запрос на токен, и в StrictMode (ref переживает повторный запуск эффекта).
  const startedFor = useRef<string | null>(null)
  const { mutate } = preview
  useEffect(() => {
    if (!token || startedFor.current === token) return
    startedFor.current = token
    mutate({ data: { token } })
  }, [token, mutate])

  return {
    data: preview.data,
    error: preview.error,
    pending: preview.isIdle || preview.isPending,
    retry: () => mutate({ data: { token } }),
  }
}
