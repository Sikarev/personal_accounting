import { Select, type SelectProps } from '@mantine/core'
import { useMemo, useState } from 'react'

import { useT } from '@/shared/i18n'
import {
  allTimezoneOptions,
  filterTimezones,
  findTimezoneOption,
  timezoneLabel,
  timezoneOptions,
} from '@/shared/lib/timezones'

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
 *
 * Полный список (~420 поясов, по `Intl.DateTimeFormat` на каждый) строится при первом
 * открытии выпадающего списка и кэшируется на модуль; до этого в нём только выбранный
 * пояс — для подписи в поле хватает одного вызова Intl. Так экран профиля открывается
 * без задержки (INP), а цена списка платится один раз за сессию.
 *
 * Сохранённый пояс может называться иначе, чем в списке браузера (`Europe/Kyiv`
 * и `Europe/Kiev`) — выбранным показывается его синоним, второй строки не появляется.
 */
export function TimezoneSelect({
  value,
  onChange,
  zones,
  size = 'md',
  onDropdownOpen,
  ...props
}: TimezoneSelectProps) {
  const t = useT()
  const [full, setFull] = useState(false)

  const all = useMemo(() => {
    if (!full) return null
    return zones ? timezoneOptions(t, { zones }) : allTimezoneOptions(t)
  }, [full, t, zones])

  const { data, selected } = useMemo(() => {
    if (!all) return { data: [{ value, label: timezoneLabel(value, t) }], selected: value }
    const found = findTimezoneOption(all, value)
    if (found) return { data: all, selected: found }
    // Пояса нет в списке браузера совсем — добавляем его, иначе поле было бы пустым.
    return { data: timezoneOptions(t, { zones, current: value }), selected: value }
  }, [all, t, value, zones])

  return (
    <Select
      size={size}
      data={data}
      value={selected}
      // Пустое значение не бывает: снять выбор нельзя (allowDeselect={false}).
      onChange={(next) => next && onChange(next)}
      onDropdownOpen={() => {
        setFull(true)
        onDropdownOpen?.()
      }}
      searchable
      allowDeselect={false}
      filter={filterTimezones}
      nothingFoundMessage={t.timezones.nothingFound}
      maxDropdownHeight={320}
      {...props}
    />
  )
}
