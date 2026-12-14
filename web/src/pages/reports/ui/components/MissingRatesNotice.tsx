import { Text } from '@mantine/core'
import { IconInfoCircle } from '@tabler/icons-react'

import { useT } from '@/shared/i18n'
import { icons } from '@/theme'
import classes from './MissingRatesNotice.module.css'

/** Валюты без единого курса ЦБ: их операции (у баланса — счета) в отчёт не вошли. */
export function MissingRatesNotice({
  codes,
  text,
}: {
  codes: readonly string[]
  /** Свой текст (баланс — про счета, а не операции); по умолчанию — про операции. */
  text?: string
}) {
  const t = useT()
  if (codes.length === 0) return null
  return (
    <div className={classes.notice}>
      <IconInfoCircle
        size={icons.size.md}
        stroke={icons.stroke}
        aria-hidden
        className={classes.noticeIcon}
      />
      <Text size="sm">{text ?? t.reports.missingRates(codes)}</Text>
    </div>
  )
}
