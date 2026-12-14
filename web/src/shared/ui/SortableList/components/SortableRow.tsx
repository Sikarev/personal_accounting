import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ActionIcon } from '@mantine/core'
import { useReducedMotion } from '@mantine/hooks'
import { IconGripVertical } from '@tabler/icons-react'
import type { ReactNode } from 'react'

import { useT } from '@/shared/i18n'
import { icons } from '@/theme'
import classes from '../SortableList.module.css'

export function SortableRow({
  id,
  label,
  withHandle,
  children,
}: {
  id: string
  label: string
  withHandle: boolean
  children: ReactNode
}) {
  const t = useT()
  const reduceMotion = useReducedMotion()
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id,
    disabled: !withHandle,
    // Без анимации перестановки соседей при reduced motion (ux.md, раздел 6).
    transition: reduceMotion ? null : undefined,
    attributes: { roleDescription: t.sortable.roleDescription },
  })

  return (
    <li
      ref={setNodeRef}
      className={classes.item}
      data-dragging={isDragging || undefined}
      // Translate, а не Transform: без масштабирования строки разной высоты не сплющиваются.
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <div className={classes.content}>{children}</div>
      {withHandle && (
        <ActionIcon
          ref={setActivatorNodeRef}
          variant="subtle"
          color="gray"
          size="xl"
          className={classes.handle}
          {...attributes}
          {...listeners}
          aria-label={t.sortable.handle(label)}
          // Экран может скрыть ручку в узкой раскладке, если у него есть другой способ
          // менять порядок (кнопки «Выше» / «Ниже»).
          data-sortable-handle
        >
          <IconGripVertical size={icons.size.md} stroke={icons.stroke} />
        </ActionIcon>
      )}
    </li>
  )
}
