import { ActionIcon, Menu } from '@mantine/core'
import { IconCopy, IconDots, IconPencil, IconTrash } from '@tabler/icons-react'
import { useRef } from 'react'

import type { Transaction } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { icons } from '@/theme'
import { ROW_MENU } from '../../model/focusTargets'
import { canDelete, canDuplicate } from '../../model/permissions'
import type { RowAction, TransactionDaysProps } from '../../model/types'
import classes from '../TransactionDays.module.css'

/**
 * Меню строки: «Изменить» (то же, что касание строки), «Дублировать» — кроме корректировки
 * и перевода со скрытым чужим счётом, «Удалить» — если видны все счета операции (`editable`)
 * или это корректировка.
 */
export function RowMenu({
  transaction,
  title,
  onAction,
}: {
  transaction: Transaction
  title: string
  onAction: TransactionDaysProps['onAction']
}) {
  const t = useT()
  const icon = (I: typeof IconPencil) => <I size={icons.size.md} stroke={icons.stroke} />
  // Действие выполняется, когда меню закрылось совсем и вернуло фокус на свою кнопку:
  // иначе окно, открытое из пункта меню (окно правки), запомнило бы для возврата
  // исчезающий пункт — и после закрытия окна фокус ушёл бы на `body`.
  const pending = useRef<RowAction | null>(null)
  const later = (action: RowAction) => () => {
    pending.current = action
  }
  return (
    // Без портала: меню остаётся внутри <main> (axe: всё содержимое — в ориентирах).
    <Menu
      position="bottom-end"
      withinPortal={false}
      transitionProps={{
        onExited: () => {
          const action = pending.current
          pending.current = null
          if (action) onAction(action, transaction)
        },
      }}
    >
      <Menu.Target>
        <ActionIcon
          variant="subtle"
          color="gray"
          radius="xl"
          className={classes.menuButton}
          aria-label={t.feed.row.actions(title)}
          {...{ [ROW_MENU]: transaction.id }}
        >
          <IconDots size={icons.size.md} stroke={icons.stroke} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item leftSection={icon(IconPencil)} onClick={later('open')}>
          {t.feed.actions.edit}
        </Menu.Item>
        {canDuplicate(transaction) && (
          <Menu.Item leftSection={icon(IconCopy)} onClick={later('duplicate')}>
            {t.feed.actions.duplicate}
          </Menu.Item>
        )}
        {canDelete(transaction) && (
          <Menu.Item
            // Цвет «проблемы» из темы: у color="red" в меню контраст ниже AA.
            className={classes.danger}
            leftSection={icon(IconTrash)}
            onClick={later('delete')}
          >
            {t.feed.actions.delete}
          </Menu.Item>
        )}
      </Menu.Dropdown>
    </Menu>
  )
}
