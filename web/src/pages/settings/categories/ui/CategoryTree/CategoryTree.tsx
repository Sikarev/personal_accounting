import { closestCenter, DndContext, MeasuringStrategy } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { useReducedMotion } from '@mantine/hooks'

import type { CategoryNode } from '@/entities/category/model/categoryTree'
import type { Category } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { useCategoryDrag } from '../../hooks/useCategoryDrag'
import { availableMoves, nodeById } from '../../model/rowMoves'
import type { CategoryAction, CategoryMove } from '../../model/types'
import { SortableRow } from './components/SortableRow'
import classes from './CategoryTree.module.css'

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

  const { flat, items, activeId, projection, indentProbe, dndProps } = useCategoryDrag(
    nodes,
    onMove,
  )

  return (
    <DndContext
      {...dndProps}
      collisionDetection={closestCenter}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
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
