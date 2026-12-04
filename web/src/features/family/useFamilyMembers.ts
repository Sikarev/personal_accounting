import { useGetMe, useListFamilyMembers } from '../../shared/api'

/**
 * Участники семьи для фильтра «Чьи операции» (лента, отчёты). Запрос — только в семье
 * из нескольких человек: одному фильтровать не по кому. Кэш общий с «Настройки → Семья».
 *
 * `members` — `undefined`, пока список грузится (или семья из одного человека).
 */
export function useFamilyMembers() {
  const me = useGetMe()
  const inFamily = (me.data?.family.memberCount ?? 1) > 1
  const query = useListFamilyMembers({ query: { enabled: inFamily } })
  return { inFamily, members: inFamily ? query.data?.items : undefined }
}
