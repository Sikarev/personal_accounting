import { Button, Loader, type ButtonProps } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useRef, useState, type ComponentPropsWithoutRef, type ReactNode, type Ref } from 'react'

import { useT } from '../../i18n'
import { useOnline } from '../../lib/network'
import { useDelayedLoading } from '../../lib/useDelayedLoading'
import { icons } from '../../../theme'

export type BusyButtonProps = Omit<ButtonProps, 'loading'> &
  Omit<ComponentPropsWithoutRef<'button'>, keyof ButtonProps | 'onClick' | 'type'> & {
    /**
     * Действие. Пока его промис не завершился, повторные нажатия игнорируются (двойной
     * щелчок не отправит запрос дважды). Ошибку показывает вызывающий — отказ промиса
     * кнопка проглатывает.
     */
    onClick: () => Promise<unknown>
    leftSection?: ReactNode
    ref?: Ref<HTMLButtonElement>
  }

/** Один тост на все нажатия без сети: повторное нажатие не плодит одинаковые тосты. */
const OFFLINE_TOAST_ID = 'busy-button-offline'

/**
 * Кнопка действия с запросом (выход из семьи, исключение участника, принятие приглашения).
 *
 * Не `loading` Mantine: тот делает кнопку `disabled`, и фокус с неё уходит на `body`
 * (техдолг №57). Здесь кнопка остаётся в фокусе, занятость — `aria-busy` для диктора
 * и индикатор на месте иконки, только если ответ дольше 300 мс (ux.md, §4). Повторное
 * нажатие отсекается ref'ом: двойной щелчок приходит раньше перерисовки.
 *
 * Без сети действие не запускается (ux.md, §4 «Нет сети»): кнопка выглядит неактивной
 * (`aria-disabled`, в порядке фокуса остаётся), нажатие объясняет причину тостом.
 * Запрос и не начинается: без этого он сразу упал бы с `NetworkError` (`networkMode:
 * 'always'` в `createQueryClient`), а так кнопка объясняет причину ещё до нажатия.
 */
export function BusyButton({ onClick, leftSection, ...rest }: BusyButtonProps) {
  const running = useRef(false)
  const [busy, setBusy] = useState(false)
  const showLoader = useDelayedLoading(busy)
  const t = useT()
  const online = useOnline()

  const click = async () => {
    if (running.current) return
    if (!online) {
      notifications.show({ id: OFFLINE_TOAST_ID, color: 'red', message: t.network.actionBlocked })
      return
    }
    running.current = true
    setBusy(true)
    try {
      await onClick()
    } catch {
      // Ошибку уже показал вызывающий (onError мутации).
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  return (
    <Button
      {...rest}
      type="button"
      aria-busy={busy || undefined}
      aria-disabled={!online || undefined}
      data-disabled={!online || undefined}
      leftSection={
        showLoader ? <Loader size={icons.size.md} color="currentColor" aria-hidden /> : leftSection
      }
      onClick={() => void click()}
    />
  )
}
