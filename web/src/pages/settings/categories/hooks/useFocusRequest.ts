import { useEffect, useState } from 'react'

/**
 * Фокус после действий, убирающих или переставляющих строку: первый существующий элемент
 * из списка селекторов, после перерисовки (и после того, как меню Mantine закрылось).
 */
export function useFocusRequest(): (selectors: string[]) => void {
  const [request, setRequest] = useState<{ selectors: string[] } | null>(null)
  useEffect(() => {
    if (!request) return
    const frame = requestAnimationFrame(() => {
      for (const selector of request.selectors) {
        const el = document.querySelector<HTMLElement>(selector)
        if (el) return el.focus()
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [request])
  return (selectors) => setRequest({ selectors })
}
