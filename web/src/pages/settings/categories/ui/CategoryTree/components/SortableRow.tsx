import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Text } from '@mantine/core'
import { IconGripVertical } from '@tabler/icons-react'

import type { Category } from '@/shared/api'
import type { Messages } from '@/shared/i18n'
import { icons } from '@/theme'
import type { RowMoves } from '../../../model/rowMoves'
import type { FlatItem } from '../../../model/treeProjection'
import type { CategoryTreeProps } from '../CategoryTree'
import { RowMenu } from './RowMenu'
import classes from '../CategoryTree.module.css'

type SortableRowProps = {
  item: FlatItem
  moves: RowMoves
  /** Уровень для отрисовки: у перетаскиваемой строки — тот, куда она встанет. */
  depth: 0 | 1
  invalid: boolean
  /** Сколько подкатегорий едет вместе с перетаскиваемым родителем. */
  childCount: number
  reducedMotion: boolean
  category: Category
  onAction: CategoryTreeProps['onAction']
  t: Messages
}

export function SortableRow({
  item,
  moves,
  depth,
  invalid,
  childCount,
  reducedMotion,
  category,
  onAction,
  t,
}: SortableRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: item.id,
    transition: reducedMotion ? null : undefined,
    attributes: { roleDescription: t.categories.dnd.roleDescription },
  })

  // Горизонтальный сдвиг не рисуем: уровень показывает отступ строки, а не её положение
  // под пальцем — так видно, куда именно встанет категория.
  const style = {
    transform: CSS.Translate.toString(transform && { ...transform, x: 0 }),
    transition,
  }

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={classes.row}
      data-depth={depth}
      data-dragging={isDragging || undefined}
      data-invalid={invalid || undefined}
      aria-level={depth + 1}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        className={classes.handle}
        {...attributes}
        {...listeners}
        aria-label={t.categories.dnd.handle(item.name)}
      >
        <IconGripVertical size={icons.size.md} stroke={icons.stroke} aria-hidden />
      </button>
      <Text className={classes.name}>
        {item.name}
        {childCount > 0 && (
          <Text span c="dimmed" size="sm">
            {' '}
            +{childCount}
          </Text>
        )}
      </Text>
      <RowMenu category={category} moves={moves} onAction={onAction} t={t} />
    </li>
  )
}
