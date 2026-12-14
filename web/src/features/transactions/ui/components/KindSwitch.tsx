import { useT } from '@/shared/i18n'
import { SegmentedChoice } from '@/shared/ui'
import { FORM_KINDS, type TransactionFormKind } from '../../model/formState'

/**
 * Переключатель «Расход / Доход / Перевод» — `SegmentedChoice` с подписями видов операции
 * (радиокнопки-сегменты: не рвут слова при шрифте 200 %, стрелки переключают).
 */
export function KindSwitch({
  value,
  onChange,
}: {
  value: TransactionFormKind
  onChange: (kind: TransactionFormKind) => void
}) {
  const t = useT()
  return (
    <SegmentedChoice
      aria-label={t.transactions.kindLabel}
      value={value}
      onChange={onChange}
      options={FORM_KINDS.map((kind) => ({ value: kind, label: t.transactions.kinds[kind] }))}
    />
  )
}
