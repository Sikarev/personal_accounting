import { Button, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useEffect, useRef } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

import { useT } from '../../shared/i18n'
import { isOnline } from '../../shared/lib/network'

/** Как часто открытая вкладка спрашивает сервер о новой версии. */
const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000

const TOAST_ID = 'app-update'

/**
 * Регистрация service worker и предложение обновиться (vite.config.ts → VitePWA).
 *
 * Новая версия применяется при следующем открытии приложения сама. Если вкладку держат
 * открытой долго, браузер сам о новой версии не узнает (SPA не делает навигаций) —
 * раз в час и при возврате во вкладку проверяем, и, если новая версия скачана, тихо
 * предлагаем её тостом «Обновить». Тост, а не плашка или окно: не перекрывает работу,
 * его можно закрыть; страница перезагружается только по нажатию — без согласия
 * пользователя введённое в форме могло бы потеряться.
 *
 * Только в production-сборке (`import.meta.env.PROD` у места использования): в dev
 * service worker не собирается.
 */
export function AppUpdatePrompt() {
  const t = useT()
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => {
        // Без сети проверка всё равно упадёт; установка новой версии уже идёт — не мешаем.
        if (!isOnline() || registration.installing) return
        registration.update().catch(() => {})
      }
      setInterval(check, UPDATE_CHECK_INTERVAL_MS)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check()
      })
    },
  })

  // Функция из хука может меняться от рендера к рендеру; тост показывается один раз
  // на появление новой версии, поэтому эффект зависит только от needRefresh.
  const update = useRef(updateServiceWorker)
  useEffect(() => {
    update.current = updateServiceWorker
  }, [updateServiceWorker])

  useEffect(() => {
    if (!needRefresh) return
    notifications.show({
      id: TOAST_ID,
      autoClose: false,
      message: (
        <Stack gap="xs" align="flex-start">
          <Text size="sm">{t.network.updateReady}</Text>
          <Button
            size="md"
            variant="light"
            onClick={() => {
              // Новый service worker берёт управление, страница перезагружается.
              void update.current(true)
            }}
          >
            {t.network.update}
          </Button>
        </Stack>
      ),
      closeButtonProps: { 'aria-label': t.common.close },
    })
  }, [needRefresh, t])

  return null
}
