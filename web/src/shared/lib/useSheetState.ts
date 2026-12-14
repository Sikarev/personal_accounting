import { useRef, useState } from 'react'

/**
 * Состояние окна (`ResponsiveSheet`), у которого меняется содержимое: что показано, открыто ли
 * и куда после закрытия вернуть фокус.
 *
 * `content` живёт дольше, чем `opened`: окно доигрывает анимацию закрытия с содержимым.
 */
export function useSheetState<T>() {
  const [content, setContent] = useState<T | null>(null)
  const [opened, setOpened] = useState(false)
  // Новый номер на каждое открытие — как `key` формы: она начинается с чистого состояния.
  const [openKey, setOpenKey] = useState(0)
  // Действие в окне убрало элемент, открывший окно: фокус ставим сами после закрытия.
  const [returnFocus, setReturnFocus] = useState(true)
  const afterClose = useRef<(() => void) | null>(null)

  return {
    content,
    opened,
    openKey,
    returnFocus,
    open: (next: T) => {
      setContent(next)
      setReturnFocus(true)
      setOpenKey((k) => k + 1)
      setOpened(true)
    },
    /** Сменить содержимое открытого окна. */
    show: (next: T) => setContent(next),
    close: () => setOpened(false),
    /** Закрыть, не возвращая фокус на открывший элемент; `after` — когда окно закрылось. */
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
