import { Button, Loader, type ButtonProps } from '@mantine/core'
import type { ComponentPropsWithoutRef, MouseEvent, ReactNode, Ref } from 'react'

import { useDelayedLoading } from '../../lib/useDelayedLoading'
import { icons } from '../../../theme'

export type PendingButtonProps = Omit<ButtonProps, 'loading'> &
  Omit<ComponentPropsWithoutRef<'button'>, keyof ButtonProps> & {
    /**
     * Идёт запрос (отправка формы, повторная загрузка): нажатия игнорируются, для диктора —
     * `aria-busy`, индикатор — если запрос дольше 300 мс.
     */
    pending: boolean
    leftSection?: ReactNode
    ref?: Ref<HTMLButtonElement>
  }

/**
 * Кнопка, состояние запроса которой известно снаружи (`isPending` мутации, `isFetching`
 * запроса): отправка формы, «Повторить», «Отправить письмо ещё раз».
 *
 * Не `loading` Mantine: тот делает кнопку `disabled`, и фокус с неё уходит на `body` —
 * в окне быстрого ввода даже за пределы `role="dialog"` (техдолг №57). Здесь кнопка
 * остаётся в фокусе и в порядке табуляции, занятость — `aria-busy` и индикатор на месте
 * иконки, только если ответ дольше 300 мс (ux.md, §4: быстрый ответ не мигает).
 *
 * Нажатие во время запроса отменяется (`preventDefault`): у кнопки `type="submit"` это
 * отменяет и отправку формы, в том числе неявную — по Enter в поле браузер «нажимает»
 * кнопку отправки. Запрос, который нужно запускать по нажатию с проверкой «уже идёт»,
 * удобнее отдать `BusyButton`: он сам следит за промисом.
 *
 * Офлайн-блокировку (`aria-disabled`, `data-disabled` из `useOfflineSubmit`) кнопка
 * пропускает как обычные атрибуты.
 */
export function PendingButton({ pending, leftSection, onClick, ...rest }: PendingButtonProps) {
  const showLoader = useDelayedLoading(pending)

  const click = (event: MouseEvent<HTMLButtonElement>) => {
    if (pending) {
      event.preventDefault()
      return
    }
    onClick?.(event)
  }

  return (
    <Button
      {...rest}
      aria-busy={pending || undefined}
      leftSection={
        showLoader ? <Loader size={icons.size.md} color="currentColor" aria-hidden /> : leftSection
      }
      onClick={click}
    />
  )
}
