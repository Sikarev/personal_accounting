import { useRef, useState } from 'react'

import type { Sheet } from '../model/sheet'

/** Состояние окна экрана «Счета»: что показано, открыто ли и куда вернуть фокус. */
export function useAccountSheet() {
  // Содержимое остаётся, пока окно доигрывает анимацию закрытия.
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [opened, setOpened] = useState(false)
  // Действие в окне убрало строку, открывшую окно: фокус ставим сами после закрытия.
  const [returnFocus, setReturnFocus] = useState(true)
  const afterClose = useRef<(() => void) | null>(null)

  return {
    sheet,
    opened,
    returnFocus,
    open: (next: Sheet) => {
      setSheet(next)
      setReturnFocus(true)
      setOpened(true)
    },
    /** Сменить содержимое открытого окна. */
    show: setSheet,
    close: () => setOpened(false),
    /** Закрыть, не возвращая фокус на строку, и выполнить `after`, когда окно закрылось. */
    closeThen: (after: () => void) => {
      setReturnFocus(false)
      afterClose.current = after
      setOpened(false)
    },
    /** Для `onExitTransitionEnd` окна. */
    handleClosed: () => {
      afterClose.current?.()
      afterClose.current = null
    },
  }
}
