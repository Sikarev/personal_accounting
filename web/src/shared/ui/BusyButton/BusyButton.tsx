import { notifications } from '@mantine/notifications'
import { useRef, useState } from 'react'

import { useT } from '@/shared/i18n'
import { useOnline } from '@/shared/lib/network'
import { PendingButton, type PendingButtonProps } from '../PendingButton/PendingButton'

export type BusyButtonProps = Omit<PendingButtonProps, 'pending' | 'onClick' | 'type'> & {
  /**
   * Действие. Пока его промис не завершился, повторные нажатия игнорируются (двойной
   * щелчок не отправит запрос дважды). Ошибку показывает вызывающий — отказ промиса
   * кнопка проглатывает.
   */
  onClick: () => Promise<unknown>
}

/** Один тост на все нажатия без сети: повторное нажатие не плодит одинаковые тосты. */
const OFFLINE_TOAST_ID = 'busy-button-offline'

/**
 * Кнопка действия с запросом (выход из семьи, исключение участника, принятие приглашения).
 *
 * Не `loading` Mantine: тот делает кнопку `disabled`, и фокус с неё уходит на `body`
 * (техдолг №57). Занятость показывает `PendingButton` (`aria-busy`, индикатор после
 * 300 мс); здесь — только запуск действия. Повторное нажатие отсекается ref'ом: двойной
 * щелчок приходит раньше перерисовки, и `pending` ещё `false`.
 *
 * Без сети действие не запускается (ux.md, §4 «Нет сети»): кнопка выглядит неактивной
 * (`aria-disabled`, в порядке фокуса остаётся), нажатие объясняет причину тостом.
 * Запрос и не начинается: без этого он сразу упал бы с `NetworkError` (`networkMode:
 * 'always'` в `createQueryClient`), а так кнопка объясняет причину ещё до нажатия.
 */
export function BusyButton({ onClick, ...rest }: BusyButtonProps) {
  const running = useRef(false)
  const [busy, setBusy] = useState(false)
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
    <PendingButton
      {...rest}
      type="button"
      pending={busy}
      aria-disabled={!online || undefined}
      data-disabled={!online || undefined}
      onClick={() => void click()}
    />
  )
}
