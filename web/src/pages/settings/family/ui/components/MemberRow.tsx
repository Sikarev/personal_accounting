import { Text } from '@mantine/core'

import type { FamilyMember } from '@/shared/api'
import { useT } from '@/shared/i18n'
import type { MemberAction } from '../../model/memberAction'
import { MemberMenu } from './MemberMenu'
import common from '../family.module.css'
import classes from './MemberRow.module.css'

/**
 * Строка участника. Роль — строкой под именем, меню — справа: на телефоне и при крупном
 * шрифте строка не разваливается на куски.
 */
export function MemberRow({
  member,
  self,
  actions,
  onAction,
}: {
  member: FamilyMember
  /** Это текущий пользователь. */
  self: boolean
  /** Пункты меню; пусто — меню нет. */
  actions: MemberAction[]
  onAction: (member: FamilyMember, action: MemberAction) => void
}) {
  const t = useT()
  return (
    <li className={classes.memberRow}>
      <div className={common.memberText}>
        <Text fw={500} className={common.wrap}>
          {member.name}
          {self && (
            <Text span c="dimmed" fw={400}>
              {' · '}
              {t.family.members.you}
            </Text>
          )}
        </Text>
        <Text size="sm">{t.family.members.roles[member.role]}</Text>
        <Text size="sm" c="dimmed" className={common.wrap}>
          {member.email}
        </Text>
      </div>
      {actions.length > 0 && <MemberMenu member={member} actions={actions} onAction={onAction} />}
    </li>
  )
}
