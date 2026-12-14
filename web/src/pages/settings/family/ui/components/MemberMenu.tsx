import { ActionIcon, Menu } from '@mantine/core'
import { IconCrown, IconDots, IconUser, IconUserMinus } from '@tabler/icons-react'
import { useRef } from 'react'

import type { FamilyMember } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { icons } from '@/theme'
import type { MemberAction } from '../../model/memberAction'
import classes from './MemberMenu.module.css'

export function MemberMenu({
  member,
  actions,
  onAction,
}: {
  member: FamilyMember
  actions: MemberAction[]
  onAction: (member: FamilyMember, action: MemberAction) => void
}) {
  const t = useT()
  // Действие — когда меню закрылось и вернуло фокус на свою кнопку (как в ленте): окно,
  // открытое из пункта меню, иначе запомнило бы для возврата исчезающий пункт.
  const pending = useRef<MemberAction | null>(null)
  const icon = (I: typeof IconDots) => <I size={icons.size.md} stroke={icons.stroke} />
  return (
    // Без портала: меню остаётся внутри <main> (axe: всё содержимое — в ориентирах).
    <Menu
      position="bottom-end"
      withinPortal={false}
      transitionProps={{
        onExited: () => {
          const action = pending.current
          pending.current = null
          if (action) onAction(member, action)
        },
      }}
    >
      <Menu.Target>
        <ActionIcon
          variant="subtle"
          color="gray"
          radius="xl"
          className={classes.menuButton}
          aria-label={t.family.members.actions(member.name)}
        >
          <IconDots size={icons.size.md} stroke={icons.stroke} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        {actions.map((action) =>
          action.type === 'role' ? (
            <Menu.Item
              key="role"
              leftSection={icon(action.role === 'owner' ? IconCrown : IconUser)}
              onClick={() => {
                pending.current = action
              }}
            >
              {action.role === 'owner' ? t.family.members.makeOwner : t.family.members.makeMember}
            </Menu.Item>
          ) : (
            <Menu.Item
              key="remove"
              // Цвет «проблемы» из темы: у color="red" в меню контраст ниже AA.
              className={classes.danger}
              leftSection={icon(IconUserMinus)}
              onClick={() => {
                pending.current = action
              }}
            >
              {t.family.members.remove}
            </Menu.Item>
          ),
        )}
      </Menu.Dropdown>
    </Menu>
  )
}
