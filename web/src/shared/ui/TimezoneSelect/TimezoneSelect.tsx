import { Select, type SelectProps } from '@mantine/core'
import { useMemo } from 'react'

import { useT } from '../../i18n'
import { filterTimezones, timezoneOptions } from '../../lib/timezones'

export type TimezoneSelectProps = Omit<
  SelectProps,
  'data' | 'value' | 'onChange' | 'searchable' | 'filter' | 'placeholder'
> & {
  /** Идентификатор IANA: `Europe/Moscow`. */
  value: string
  onChange: (timezone: string) => void
  /** Список поясов (Storybook, тесты); по умолчанию — все, что знает браузер. */
  zones?: readonly string[]
}

/**
 * Часовой пояс: список IANA с поиском и понятными подписями «Москва (UTC+3)» —
 * сначала пояса России, потом остальные по смещению (`shared/lib/timezones`).
 * Ищет по-русски, по идентификатору («new york») и по смещению («+3»).
 */
export function TimezoneSelect({
  value,
  onChange,
  zones,
  size = 'md',
  ...props
}: TimezoneSelectProps) {
  const t = useT()
  // ~420 поясов: подписи считаются через Intl один раз, а не на каждый рендер и выбор.
  const all = useMemo(() => timezoneOptions(t, { zones }), [t, zones])
  // Значения нет в списке браузера (устаревшее имя) — пересобираем список с ним.
  const data = useMemo(
    () =>
      all.some((group) => group.items.some((item) => item.value === value))
        ? all
        : timezoneOptions(t, { current: value, zones }),
    [all, t, value, zones],
  )
  return (
    <Select
      size={size}
      data={data}
      value={value}
      // Пустое значение не бывает: снять выбор нельзя (allowDeselect={false}).
      onChange={(next) => next && onChange(next)}
      searchable
      allowDeselect={false}
      filter={filterTimezones}
      nothingFoundMessage={t.timezones.nothingFound}
      maxDropdownHeight={320}
      {...props}
    />
  )
}
