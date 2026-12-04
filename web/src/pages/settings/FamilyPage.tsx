import { Stack } from '@mantine/core'

import { paths } from '../../app/navigation'
import { useGetMe, useListFamilyMembers } from '../../shared/api'
import { useT } from '../../shared/i18n'
import { useMobileLayout } from '../../shared/lib/useMobileLayout'
import { PageHeader } from '../../shared/ui'
import { InvitesSection } from './family/InvitesSection'
import { LeaveSection } from './family/LeaveSection'
import { MembersSection } from './family/MembersSection'
import classes from './profile/profile.module.css'

/**
 * «Настройки → Семья» (requirements 5.3): участники и роли, приглашения (только владельцу),
 * выход из семьи. Блоки — как в «Профиле»: карточки с заголовками h2.
 *
 * `/me` внутри оболочки всегда в кэше; роль и число участников берутся из него, список
 * участников — из `GET /family/members` (у блока свои загрузка и ошибка).
 */
export function FamilyPage() {
  const t = useT()
  const mobile = useMobileLayout()
  const me = useGetMe()
  const members = useListFamilyMembers()
  if (!me.data) return null
  const { user, family } = me.data
  const isOwner = family.role === 'owner'
  // Список участников свежее `memberCount` из `/me` (кто-то мог вступить или уйти).
  const memberCount = members.data?.items.length ?? family.memberCount

  return (
    <>
      <PageHeader
        title={t.family.title}
        back={mobile ? { to: paths.settings, label: t.settings.back } : undefined}
      />
      <Stack gap="lg" className={classes.column}>
        <MembersSection query={members} meId={user.id} isOwner={isOwner} />
        {isOwner && <InvitesSection user={user} />}
        {/* Единственному участнику выходить некуда (409 sole_member) — блока нет вовсе. */}
        {memberCount > 1 && (
          <LeaveSection members={members.data?.items} meId={user.id} isOwner={isOwner} />
        )}
      </Stack>
    </>
  )
}
