import { useEffect, useRef, useState } from 'react'

type Target = 'field' | 'toggle' | 'result'

/**
 * Фокус у раскрывающейся формы блока (смена e-mail, пароля): кнопка «Изменить…» заменяется
 * формой и обратно — элемент с фокусом исчезает, и фокус упал бы на `body`.
 * - открыли форму — фокус в первое поле;
 * - отменили — на кнопку «Изменить…»;
 * - отправили — на сообщение о результате (если его нет — на кнопку).
 *
 * Цель запоминается в состоянии и ставится эффектом после перерисовки, когда нужный
 * элемент уже в DOM.
 */
export function useFocusAfterToggle() {
  const [pending, setPending] = useState<{ target: Target } | null>(null)
  const fieldRef = useRef<HTMLInputElement>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const resultRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!pending) return
    const element =
      pending.target === 'field'
        ? fieldRef.current
        : pending.target === 'result'
          ? (resultRef.current ?? toggleRef.current)
          : toggleRef.current
    element?.focus()
  }, [pending])

  // Новый объект при каждом запросе: повторный запрос той же цели тоже срабатывает.
  const request = (target: Target) => setPending({ target })

  return { request, fieldRef, toggleRef, resultRef }
}
