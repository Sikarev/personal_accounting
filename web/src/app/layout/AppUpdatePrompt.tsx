import { Button, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useEffect, useRef, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

import { useT } from '../../shared/i18n'
import { isOnline } from '../../shared/lib/network'

/** Как часто открытая вкладка спрашивает сервер о новой версии. */
const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000

/** Тост «доступна новая версия»; «приложение обновлено» — с суффиксом `-done`. */
const TOAST_ID = 'app-update'

/**
 * Регистрация service worker и предложение обновиться (vite.config.ts → VitePWA).
 *
 * Новая версия применяется при следующем открытии приложения сама. Если вкладку держат
 * открытой долго, браузер сам о новой версии не узнает (SPA не делает навигаций) —
 * раз в час и при возврате во вкладку проверяем, и, если новая версия скачана, тихо
 * предлагаем её тостом «Обновить». Тост, а не плашка или окно: не перекрывает работу,
 * его можно закрыть.
 *
 * Страница перезагружается только там, где нажали «Обновить». Новый service worker один
 * на все вкладки: когда он берёт управление, событие `controlling` приходит в каждую
 * открытую вкладку, и без `onNeedReload` vite-plugin-pwa перезагрузил бы их все —
 * введённое в формах соседних вкладок потерялось бы. Остальным вкладкам — тост
 * «Приложение обновлено» с кнопкой перезагрузки: старых чанков в кэше уже может не быть,
 * и ленивый экран там может не открыться, пока страницу не перезагрузят.
 *
 * Только в production-сборке (`import.meta.env.PROD` у места использования): в dev
 * service worker не собирается.
 */
export function AppUpdatePrompt() {
  const t = useT()
  // «Обновить» нажали в этой вкладке — её и перезагружаем, когда новая версия возьмёт
  // управление. Ref, а не состояние: читает его колбэк, переданный при регистрации.
  const reloadRequested = useRef(false)
  const [updatedElsewhere, setUpdatedElsewhere] = useState(false)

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
    onNeedReload() {
      if (reloadRequested.current) window.location.reload()
      else setUpdatedElsewhere(true)
    },
  })

  // Функция из хука может меняться от рендера к рендеру; тост показывается один раз
  // на появление новой версии, поэтому эффект зависит только от needRefresh.
  const update = useRef(updateServiceWorker)
  useEffect(() => {
    update.current = updateServiceWorker
  }, [updateServiceWorker])

  useEffect(() => {
    if (!needRefresh || updatedElsewhere) return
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
              // Новый service worker берёт управление, эта вкладка перезагружается
              // (onNeedReload), остальные получают тост «Приложение обновлено».
              reloadRequested.current = true
              void update.current()
            }}
          >
            {t.network.update}
          </Button>
        </Stack>
      ),
      closeButtonProps: { 'aria-label': t.common.close },
    })
  }, [needRefresh, updatedElsewhere, t])

  useEffect(() => {
    if (!updatedElsewhere) return
    // Тост «доступна новая версия», если он ещё открыт, сменяется этим.
    notifications.hide(TOAST_ID)
    notifications.show({
      id: `${TOAST_ID}-done`,
      autoClose: false,
      message: (
        <Stack gap="xs" align="flex-start">
          <Text size="sm">{t.network.updatedElsewhere}</Text>
          <Button size="md" variant="light" onClick={() => window.location.reload()}>
            {t.network.reload}
          </Button>
        </Stack>
      ),
      closeButtonProps: { 'aria-label': t.common.close },
    })
  }, [updatedElsewhere, t])

  return null
}
