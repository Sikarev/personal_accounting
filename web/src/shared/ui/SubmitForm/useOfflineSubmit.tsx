import { Text } from '@mantine/core'
import { useId, useState, type ReactNode } from 'react'

import { useT } from '../../i18n'
import { useOnline } from '../../lib/network'

export type OfflineSubmit = {
  online: boolean
  /**
   * Вызывать первой строкой обработчика отправки: без сети возвращает `true` — запрос
   * не отправлять. Пояснение у кнопки тогда объявляется диктору (`role="alert"`).
   */
  blocked: () => boolean
  /**
   * Атрибуты кнопки отправки. Без сети кнопка выглядит неактивной (`data-disabled` —
   * стиль Mantine), но остаётся в порядке фокуса: `aria-disabled` вместо `disabled`
   * (техдолг №57) и `aria-describedby` на пояснение.
   */
  buttonProps: {
    'aria-disabled'?: true
    'data-disabled'?: true
    'aria-describedby'?: string
  }
  /** Пояснение под кнопкой; без сети — текст, иначе `null`. */
  note: ReactNode
}

/**
 * Явная блокировка отправки формы без сети (ux.md, §4 «Нет сети»): кнопка неактивна
 * и рядом сказано почему, введённое остаётся в полях. Без этого изменение TanStack Query
 * встало бы на паузу до появления сети — кнопка крутилась бы без объяснения, а запрос
 * ушёл бы позже, когда пользователь, возможно, уже ввёл всё заново.
 *
 * Встроено в `SubmitForm`; формы со своей разметкой (категории) используют напрямую.
 */
export function useOfflineSubmit(): OfflineSubmit {
  const t = useT()
  const online = useOnline()
  const noteId = useId()
  // Попытки отправить без сети: при каждой пояснение монтируется заново с role="alert",
  // и диктор зачитывает его снова (фокус остаётся на кнопке или в поле).
  const [attempts, setAttempts] = useState(0)

  const blocked = () => {
    if (online) return false
    setAttempts((n) => n + 1)
    return true
  }

  if (online) {
    // Сеть вернулась — счётчик с нуля, иначе при следующем обрыве пояснение сразу стало бы
    // alert. Смена состояния во время рендера — штатный приём React для производного
    // состояния: React перерисует компонент сразу, до отрисовки на экран.
    if (attempts !== 0) setAttempts(0)
    return { online, blocked, buttonProps: {}, note: null }
  }

  return {
    online,
    blocked,
    buttonProps: { 'aria-disabled': true, 'data-disabled': true, 'aria-describedby': noteId },
    note: (
      <Text
        key={attempts}
        id={noteId}
        size="sm"
        c="dimmed"
        role={attempts > 0 ? 'alert' : undefined}
      >
        {t.network.submitBlocked}
      </Text>
    ),
  }
}
