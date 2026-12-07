import { useCallback } from 'react'

/**
 * Тосты на mobile — сверху (под клавиатурой их не было бы видно), а там же шапка окна
 * на всю высоту: заголовок и крестик. Чтобы тост не закрывал шапку, открытое окно
 * сообщает, где она кончается, — CSS-переменной на `<html>`; контейнер тостов
 * (`AppNotifications`) опускается ниже неё.
 *
 * Значение — нижний край шапки в пикселях от верха экрана. Переменной нет — окна нет
 * или его шапка далеко от верха (невысокая панель): тосты на обычном месте.
 */
export const SHEET_HEADER_BOTTOM_VAR = '--app-sheet-header-bottom'

/**
 * Шапка ниже этой доли экрана тосту не мешает: невысокая панель открыта снизу, тост сверху
 * над затемнением. Опускать тост под такую шапку значило бы закрыть им содержимое окна.
 * Четверть экрана — с запасом на тост в две строки при шрифте 200 %.
 */
const TOP_ZONE_SHARE = 0.25

// Открытые окна → нижний край шапки (или null — шапка не у верха). Map хранит порядок
// добавления: учитывается последнее открытое окно — оно сверху и с ним работают.
const headers = new Map<symbol, number | null>()

function apply() {
  const latest = [...headers.values()].at(-1)
  const style = document.documentElement.style
  if (latest == null) style.removeProperty(SHEET_HEADER_BOTTOM_VAR)
  else style.setProperty(SHEET_HEADER_BOTTOM_VAR, `${Math.ceil(latest)}px`)
}

/**
 * Сдвиг по вертикали от CSS-трансформаций предков: панель выезжает снизу через
 * `transform`, и во время анимации `getBoundingClientRect` даёт промежуточное место.
 * Вычитаем сдвиг — получаем место шапки в открытом окне, не дожидаясь конца анимации.
 */
function translateY(element: Element): number {
  let total = 0
  for (let el: Element | null = element; el; el = el.parentElement) {
    const transform = getComputedStyle(el).transform
    if (transform && transform !== 'none') total += new DOMMatrixReadOnly(transform).m42
  }
  return total
}

/**
 * Ref-колбэк для элемента внутри шапки окна (заголовок). Пока элемент на странице
 * (окно открыто или доигрывает закрытие), положение шапки отслеживается: изменение
 * размера панели (высота по содержимому) и экрана (поворот).
 */
export function useToastsBelowSheetHeader() {
  return useCallback((node: HTMLElement | null) => {
    const header = node?.closest('header')
    if (!header) return

    const key = Symbol('sheet')
    const measure = () => {
      const rect = header.getBoundingClientRect()
      const shift = translateY(header)
      const nearTop = rect.top - shift < window.innerHeight * TOP_ZONE_SHARE
      headers.set(key, nearTop ? rect.bottom - shift : null)
      apply()
    }

    // Панель меняет высоту — шапка невысокой панели сдвигается. Первый вызов — сразу
    // после начала наблюдения.
    const observer = new ResizeObserver(measure)
    observer.observe(header.parentElement ?? header)
    window.addEventListener('resize', measure)

    // React 19: функция, возвращённая ref-колбэком, вызывается при снятии элемента.
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
      headers.delete(key)
      apply()
    }
  }, [])
}
