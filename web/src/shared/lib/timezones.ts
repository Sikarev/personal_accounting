import type { ComboboxItem, ComboboxItemGroup, OptionsFilter } from '@mantine/core'

import type { Messages } from '../i18n'
import { matchesSearch } from './search'

// Часовые пояса для выбора в профиле: понятные подписи «Москва (UTC+3)» без зависимостей.
//
// Названия зон из Intl не годятся: `timeZoneName: 'longGeneric'` в ru-RU даёт
// «Красноярск, стандартное время» для Новосибирска и «Москва» для Минска — по названию
// метазоны, а не города. Поэтому русские названия городов — свой словарь
// (`t.timezones.names`, популярные пояса), остальные — город из идентификатора IANA
// латиницей («America/New_York» → «New York»). Смещение берётся из Intl на текущий момент
// (у поясов с летним временем оно меняется дважды в год).

/** Пояса России с запада на восток — первая группа списка. */
export const RUSSIAN_TIMEZONES = [
  'Europe/Kaliningrad',
  'Europe/Moscow',
  'Europe/Simferopol',
  'Europe/Kirov',
  'Europe/Volgograd',
  'Europe/Astrakhan',
  'Europe/Saratov',
  'Europe/Ulyanovsk',
  'Europe/Samara',
  'Asia/Yekaterinburg',
  'Asia/Omsk',
  'Asia/Novosibirsk',
  'Asia/Barnaul',
  'Asia/Tomsk',
  'Asia/Novokuznetsk',
  'Asia/Krasnoyarsk',
  'Asia/Irkutsk',
  'Asia/Chita',
  'Asia/Yakutsk',
  'Asia/Khandyga',
  'Asia/Vladivostok',
  'Asia/Ust-Nera',
  'Asia/Magadan',
  'Asia/Sakhalin',
  'Asia/Srednekolymsk',
  'Asia/Kamchatka',
  'Asia/Anadyr',
] as const

/** Смещение пояса от UTC в минутах в момент `now`; `null`, если Intl пояс не знает. */
export function utcOffsetMinutes(timeZone: string, now: Date): number | null {
  try {
    // en-US: формат «GMT+3», «GMT-5», «GMT+5:30», «GMT» — разбирать его надёжнее,
    // чем локализованный.
    const part = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'shortOffset' })
      .formatToParts(now)
      .find((p) => p.type === 'timeZoneName')?.value
    if (!part) return null
    if (part === 'GMT' || part === 'UTC') return 0
    const match = /^(?:GMT|UTC)([+-])(\d{1,2})(?::(\d{2}))?$/.exec(part)
    if (!match) return null
    const minutes = Number(match[2]) * 60 + Number(match[3] ?? 0)
    return match[1] === '-' ? -minutes : minutes
  } catch {
    // Неизвестный пояс — RangeError.
    return null
  }
}

/** «UTC+3», «UTC−5» (настоящий минус, ux.md), «UTC+5:30», «UTC+0». */
export function formatUtcOffset(minutes: number): string {
  const sign = minutes < 0 ? '−' : '+'
  const abs = Math.abs(minutes)
  const hours = Math.floor(abs / 60)
  const rest = abs % 60
  return `UTC${sign}${hours}${rest ? `:${String(rest).padStart(2, '0')}` : ''}`
}

/** Название пояса без смещения: русское из словаря или город из идентификатора. */
export function timezoneName(timeZone: string, t: Messages): string {
  const names: Readonly<Record<string, string>> = t.timezones.names
  const known = names[timeZone]
  if (known) return known
  const city = timeZone.split('/').pop() ?? timeZone
  return city.replaceAll('_', ' ')
}

/** Подпись пояса: «Москва (UTC+3)»; пояс, которого Intl не знает, — просто названием. */
export function timezoneLabel(timeZone: string, t: Messages, now: Date = new Date()): string {
  const offset = utcOffsetMinutes(timeZone, now)
  const name = timezoneName(timeZone, t)
  return offset === null ? name : `${name} (${formatUtcOffset(offset)})`
}

/** Все пояса, которые знает браузер. Старые браузеры без `supportedValuesOf` — только Россия. */
export function supportedTimezones(): string[] {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: 'timeZone') => string[] }
  let list: string[] = []
  try {
    list = intl.supportedValuesOf?.('timeZone') ?? []
  } catch {
    list = []
  }
  const all = new Set<string>(list.length > 0 ? list : RUSSIAN_TIMEZONES)
  // В списке Chrome и Node нет «UTC», а API его принимает — пусть будет выбор.
  all.add('UTC')
  return [...all]
}

/**
 * Варианты списка: группа «Россия» (с запада на восток), затем остальные по смещению
 * и названию. `current` (сохранённый пояс) попадает в список, даже если браузер
 * его не перечисляет (устаревшее имя вроде `Europe/Kiev`), — иначе поле было бы пустым.
 */
export function timezoneOptions(
  t: Messages,
  options: { current?: string; now?: Date; zones?: readonly string[] } = {},
): ComboboxItemGroup<ComboboxItem>[] {
  const now = options.now ?? new Date()
  const zones = new Set(options.zones ?? supportedTimezones())
  if (options.current) zones.add(options.current)

  const russian = new Set<string>(RUSSIAN_TIMEZONES)
  const first: ComboboxItem[] = []
  for (const zone of RUSSIAN_TIMEZONES) {
    if (zones.has(zone)) first.push({ value: zone, label: timezoneLabel(zone, t, now) })
  }

  const rest = [...zones]
    .filter((zone) => !russian.has(zone))
    .map((zone) => ({
      value: zone,
      label: timezoneLabel(zone, t, now),
      offset: utcOffsetMinutes(zone, now) ?? 0,
    }))
    .sort((a, b) => a.offset - b.offset || a.label.localeCompare(b.label, 'ru'))
    .map(({ value, label }) => ({ value, label }))

  return [
    { group: t.timezones.groupRussia, items: first },
    { group: t.timezones.groupOther, items: rest },
  ].filter((g) => g.items.length > 0)
}

/**
 * Поиск пояса: по подписи (без регистра и «ё/е») и по идентификатору IANA —
 * «new york», «Asia/Tokyo», «+3».
 */
export const filterTimezones: OptionsFilter = ({ options, search }) => {
  const matches = (item: ComboboxItem) =>
    matchesSearch(item.label, search) || matchesSearch(item.value.replaceAll('_', ' '), search)
  return options
    .map((o) => ('group' in o ? { ...o, items: o.items.filter(matches) } : o))
    .filter((o) => ('group' in o ? o.items.length > 0 : matches(o as ComboboxItem)))
}
