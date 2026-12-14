import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragMoveEvent,
  type DragOverEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { useReducedMotion } from '@mantine/hooks'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'

import type { CategoryNode } from '@/entities/category/model/categoryTree'
import type { Category } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { availableMoves, nodeById } from '../../model/rowMoves'
import {
  currentPlace,
  flattenTree,
  getProjection,
  withoutChildrenOf,
  type Projection,
} from '../../model/treeProjection'
import type { CategoryAction, CategoryMove } from '../../model/types'
import { SortableRow } from './components/SortableRow'
import classes from './CategoryTree.module.css'

/**
 * Шаг уровня при перетаскивании до первого замера, px. Настоящий шаг измеряется в начале
 * перетаскивания по визуальному отступу подкатегории (`--tree-indent` в CSS): он в rem и
 * растёт с системным шрифтом, а в узком контейнере уменьшается.
 */
const DEFAULT_INDENT_PX = 32

export type CategoryTreeProps = {
  /** Активное дерево одного вида (`activeTree`). */
  nodes: readonly CategoryNode[]
  /** Доступное имя списка: «Категории расходов». */
  label: string
  onMove: (move: CategoryMove) => void
  onAction: (action: CategoryAction, category: Category) => void
}

/**
 * Дерево категорий с перетаскиванием (@dnd-kit): порядок среди соседей, перенос подкатегории
 * к другому родителю или на верхний уровень, категории без подкатегорий — внутрь другой.
 *
 * - Мышь и касание: тянуть за ручку; сдвиг вправо/влево меняет уровень. У ручки
 *   `touch-action: none`, поэтому прокрутка пальцем по остальной строке работает как обычно.
 * - Клавиатура: пробел/Enter на ручке — взять, стрелки вверх/вниз — место, вправо/влево —
 *   уровень, пробел/Enter — положить, Esc — отменить. Озвучка (`announcements`
 *   и инструкции @dnd-kit) — по-русски.
 * - `prefers-reduced-motion`: строки переставляются без анимации.
 *
 * Без перетаскивания (WCAG 2.5.7) — пункты меню строки «Выше», «Ниже» и «Переместить в…».
 * В узком контейнере (крупный шрифт на телефоне) ручка скрыта — остаются они.
 */
export function CategoryTree({ nodes, label, onMove, onAction }: CategoryTreeProps) {
  const t = useT()
  const reducedMotion = useReducedMotion()

  const flat = useMemo(() => flattenTree(nodes), [nodes])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)
  const [offsetX, setOffsetX] = useState(0)
  const [indent, setIndent] = useState(DEFAULT_INDENT_PX)
  const indentProbe = useRef<HTMLSpanElement>(null)

  const items = useMemo(() => withoutChildrenOf(flat, activeId), [flat, activeId])
  const projection =
    activeId && overId ? getProjection(items, activeId, overId, offsetX, indent) : null

  // Состояние перетаскивания дублируется в ref: @dnd-kit вызывает `announcements` и
  // `coordinateGetter` синхронно, в том же обработчике события, до перерисовки — значения
  // из состояния там были бы на шаг позади.
  const drag = useRef({
    activeId: null as string | null,
    overId: null as string | null,
    offsetX: 0,
    indent: DEFAULT_INDENT_PX,
  })
  const itemsRef = useRef(items)
  useLayoutEffect(() => {
    itemsRef.current = items
  }, [items])
  const endMessage = useRef<string | undefined>(undefined)
  const lastMessage = useRef<string | undefined>(undefined)

  const projectNow = (): Projection | null => {
    const { activeId: a, overId: o, offsetX: x, indent: step } = drag.current
    return a && o ? getProjection(itemsRef.current, a, o, x, step) : null
  }

  // Стрелки вправо/влево меняют уровень: сдвигаем «курсор» на шаг отступа, но не дальше
  // допустимого (иначе пришлось бы жать обратно несколько раз). Вверх/вниз — штатный
  // переход к соседней строке @dnd-kit, с сохранением выбранного сдвига.
  const coordinateGetter: KeyboardCoordinateGetter = (event, args) => {
    const { currentCoordinates } = args
    if (event.code === 'ArrowRight' || event.code === 'ArrowLeft') {
      event.preventDefault()
      const active = itemsRef.current.find((i) => i.id === drag.current.activeId)
      const current = projectNow()
      if (!active || !current || !current.valid) return currentCoordinates
      const wantedDepth = Math.min(
        1,
        Math.max(0, current.depth + (event.code === 'ArrowRight' ? 1 : -1)),
      )
      const offset = (wantedDepth - active.depth) * drag.current.indent
      return { x: currentCoordinates.x - drag.current.offsetX + offset, y: currentCoordinates.y }
    }
    const next = sortableKeyboardCoordinates(event, args)
    return next && { x: next.x + drag.current.offsetX, y: next.y }
  }

  const sensors = useSensors(
    // Небольшой порог: клик по ручке без движения не начинает перетаскивание.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter,
      // Прокрутка к строке — мгновенная (и без анимации для prefers-reduced-motion).
      // С плавной (умолчание @dnd-kit) в длинном списке частые нажатия стрелки
      // считались от ещё не докрученной страницы, и строка «застревала» на полпути.
      scrollBehavior: 'auto',
    }),
  )

  const nameOf = (id: string | null) => flat.find((i) => i.id === id)?.name ?? ''

  const describe = (p: Projection | null): string | undefined => {
    const name = nameOf(drag.current.activeId)
    if (!p) return undefined
    if (!p.valid) return t.categories.dnd.notAllowed(name)
    const place = p.parentId
      ? t.categories.dnd.inParent(nameOf(p.parentId))
      : t.categories.dnd.topLevel
    return t.categories.dnd.position(name, place, p.index + 1, p.total)
  }

  // Повтор той же фразы диктор не озвучивает заново — отдаём только изменения.
  const announceChange = () => {
    const message = describe(projectNow())
    if (message === lastMessage.current) return undefined
    lastMessage.current = message
    return message
  }

  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      lastMessage.current = undefined
      return t.categories.dnd.picked(nameOf(String(active.id)))
    },
    onDragOver: announceChange,
    onDragMove: announceChange,
    onDragEnd: () => endMessage.current,
    onDragCancel: ({ active }) => t.categories.dnd.cancelled(nameOf(String(active.id))),
  }

  const reset = () => {
    drag.current = { ...drag.current, activeId: null, overId: null, offsetX: 0 }
    setActiveId(null)
    setOverId(null)
    setOffsetX(0)
  }

  const handleDragStart = ({ active }: DragStartEvent) => {
    const id = String(active.id)
    // Шаг уровня = видимый отступ подкатегории сейчас (шрифт и ширина могли измениться).
    const measured = indentProbe.current?.getBoundingClientRect().width || DEFAULT_INDENT_PX
    drag.current = { activeId: id, overId: id, offsetX: 0, indent: measured }
    setIndent(measured)
    setActiveId(id)
    setOverId(id)
    setOffsetX(0)
  }

  const handleDragMove = ({ delta }: DragMoveEvent) => {
    drag.current.offsetX = delta.x
    setOffsetX(delta.x)
  }

  const handleDragOver = ({ over }: DragOverEvent) => {
    const id = over ? String(over.id) : null
    drag.current.overId = id
    setOverId(id)
  }

  const handleDragEnd = ({ active }: DragEndEvent) => {
    const id = String(active.id)
    const p = projectNow()
    const before = currentPlace(flat, id)
    const name = nameOf(id)
    reset()

    if (!p || !p.valid || !before) {
      endMessage.current =
        p && !p.valid ? t.categories.dnd.notAllowed(name) : t.categories.dnd.unchanged(name)
      return
    }
    if (p.parentId === before.parentId && p.index === before.index) {
      endMessage.current = t.categories.dnd.unchanged(name)
      return
    }
    endMessage.current = t.categories.dnd.dropped(name)
    onMove({ id, parentId: p.parentId, visibleIndex: p.index })
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: t.categories.dnd.instructions },
      }}
      onDragStart={handleDragStart}
      onDragMove={handleDragMove}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={reset}
    >
      <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        {/* Обёртка — контейнер для @container в CSS: раскладка строки зависит от ширины
            списка, а не экрана (крупный шрифт на телефоне). */}
        <div className={classes.tree}>
          <span ref={indentProbe} className={classes.indentProbe} aria-hidden />
          <ul className={classes.list} aria-label={label}>
            {items.map((item) => (
              <SortableRow
                key={item.id}
                item={item}
                moves={availableMoves(flat, nodes, item)}
                depth={item.id === activeId && projection?.valid ? projection.depth : item.depth}
                invalid={item.id === activeId && projection?.valid === false}
                childCount={
                  item.id === activeId ? flat.filter((i) => i.parentId === item.id).length : 0
                }
                reducedMotion={reducedMotion}
                category={nodeById(nodes, item.id)}
                onAction={onAction}
                t={t}
              />
            ))}
          </ul>
        </div>
      </SortableContext>
    </DndContext>
  )
}
