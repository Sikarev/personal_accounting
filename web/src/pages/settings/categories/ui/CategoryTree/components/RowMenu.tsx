import { ActionIcon, Menu } from '@mantine/core'
import {
  IconArchive,
  IconArrowDown,
  IconArrowUp,
  IconArrowsMove,
  IconDotsVertical,
  IconPencil,
  IconSubtask,
  IconTrash,
} from '@tabler/icons-react'

import type { Category } from '@/shared/api'
import type { Messages } from '@/shared/i18n'
import { icons } from '@/theme'
import type { RowMoves } from '../../../model/rowMoves'
import type { CategoryTreeProps } from '../CategoryTree'
import classes from '../CategoryTree.module.css'

export function RowMenu({
  category,
  moves,
  onAction,
  t,
}: {
  category: Category
  moves: RowMoves
  onAction: CategoryTreeProps['onAction']
  t: Messages
}) {
  const icon = (I: typeof IconPencil) => <I size={icons.size.md} stroke={icons.stroke} />
  const isTopLevel = category.parentId === null
  return (
    // Без портала: меню остаётся внутри <main> (axe: всё содержимое — в ориентирах).
    <Menu position="bottom-end" withinPortal={false}>
      <Menu.Target>
        <ActionIcon
          variant="subtle"
          color="gray"
          radius="xl"
          className={classes.menuButton}
          aria-label={t.categories.actionsLabel(category.name)}
          data-category-menu={category.id}
        >
          <IconDotsVertical size={icons.size.md} stroke={icons.stroke} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item leftSection={icon(IconPencil)} onClick={() => onAction('rename', category)}>
          {t.categories.rename}
        </Menu.Item>
        {isTopLevel && (
          <Menu.Item leftSection={icon(IconSubtask)} onClick={() => onAction('addSub', category)}>
            {t.categories.addSub}
          </Menu.Item>
        )}
        {moves.up && (
          <Menu.Item leftSection={icon(IconArrowUp)} onClick={() => onAction('up', category)}>
            {t.categories.moveUp}
          </Menu.Item>
        )}
        {moves.down && (
          <Menu.Item leftSection={icon(IconArrowDown)} onClick={() => onAction('down', category)}>
            {t.categories.moveDown}
          </Menu.Item>
        )}
        {moves.moveTo && (
          <Menu.Item leftSection={icon(IconArrowsMove)} onClick={() => onAction('move', category)}>
            {t.categories.moveTo}
          </Menu.Item>
        )}
        <Menu.Item leftSection={icon(IconArchive)} onClick={() => onAction('archive', category)}>
          {t.categories.archive}
        </Menu.Item>
        {/* У Mantine разделитель без роли; внутри role="menu" ему место как separator. */}
        <Menu.Divider role="separator" />
        <Menu.Item
          // Цвет «проблемы» из темы: у color="red" в меню контраст 3.3:1 — ниже AA.
          className={classes.danger}
          leftSection={icon(IconTrash)}
          onClick={() => onAction('merge', category)}
        >
          {t.categories.remove}
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  )
}
