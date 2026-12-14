import type { ComboboxItem, ComboboxItemGroup, OptionsFilter } from '@mantine/core'

import type { Messages } from '@/shared/i18n'
import { matchesSearch } from './search'

// Часовые пояса для выбора в профиле: понятные подписи «Москва (UTC+3)» без зависимостей.
//
// Названия зон из Intl не годятся: `timeZoneName: 'longGeneric'` в ru-RU даёт
// «Красноярск, стандартное время» для Новосибирска и «Москва» для Минска — по названию
// метазоны, а не города. Поэтому русские названия городов — свой словарь
// (`t.timezones.names`, популярные пояса), остальные — город из идентификатора IANA
// латиницей («America/New_York» → «New York»). Смещение берётся из Intl на текущий момент
// (у поясов с летним временем оно меняется дважды в год).
//
// Синонимы. У одного пояса бывает несколько имён IANA: `Europe/Kyiv` и `Europe/Kiev`,
// `Asia/Kolkata` и `Asia/Calcutta`. Chrome и Node (V8 + ICU) знают только старые имена:
// в `supportedValuesOf` нет `Europe/Kyiv`, а `resolvedOptions().timeZone` для него
// возвращает `Europe/Kiev`; Firefox — наоборот. Пояс, сохранённый в одном браузере,
// в другом может называться иначе, поэтому пояса сравниваются по каноническому имени
// текущего браузера (`canonicalTimezone`), а не по строке.
//
// Цена. Каждый пояс — один `Intl.DateTimeFormat` (~0,1–0,2 мс, на слабом телефоне больше),
// а их ~420. Поэтому сведения о поясе (каноническое имя и смещение) кэшируются на модуль —
// на время жизни вкладки, а полный список строится только при первом открытии выпадающего
// списка (`TimezoneSelect`) и тоже кэшируется. Смещение на момент первого расчёта: если
// за время сессии сменится летнее время, подписи обновятся после перезагрузки страницы.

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

type ZoneInfo = { canonical: string; offset: number | null }

/** Разобрать «GMT+3», «GMT-5», «GMT+5:30», «GMT» (формат en-US) в минуты. */
function parseOffset(part: string | undefined): number | null {
  if (!part) return null
  if (part === 'GMT' || part === 'UTC') return 0
  const match = /^(?:GMT|UTC)([+-])(\d{1,2})(?::(\d{2}))?$/.exec(part)
  if (!match) return null
  const minutes = Number(match[2]) * 60 + Number(match[3] ?? 0)
  return match[1] === '-' ? -minutes : minutes
}

/**
 * Каноническое имя и смещение одним `Intl.DateTimeFormat`. `null` — Intl пояс не знает.
 * en-US: формат смещения «GMT+3» разбирать надёжнее, чем локализованный.
 */
function readZone(timeZone: string, now: Date): ZoneInfo | null {
  try {
    const format = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'shortOffset' })
    const part = format.formatToParts(now).find((p) => p.type === 'timeZoneName')?.value
    return { canonical: format.resolvedOptions().timeZone, offset: parseOffset(part) }
  } catch {
    // Неизвестный пояс — RangeError.
    return null
  }
}

/** Кэш сведений о поясах на время жизни вкладки (см. «Цена» выше). */
const zoneCache = new Map<string, ZoneInfo | null>()

function zoneInfo(timeZone: string, now?: Date): ZoneInfo | null {
  // Явный момент (тесты, летнее время) — без кэша.
  if (now) return readZone(timeZone, now)
  let info = zoneCache.get(timeZone)
  if (info === undefined) {
    info = readZone(timeZone, new Date())
    zoneCache.set(timeZone, info)
  }
  return info
}

/**
 * Каноническое имя пояса в этом браузере: `Europe/Kyiv` в Chrome → `Europe/Kiev`.
 * Пояс, которого Intl не знает, — как есть.
 */
export function canonicalTimezone(timeZone: string): string {
  return zoneInfo(timeZone)?.canonical ?? timeZone
}

/** Один и тот же ли это пояс (с учётом синонимов вроде `Europe/Kyiv` и `Europe/Kiev`). */
export function sameTimezone(a: string, b: string): boolean {
  return a === b || canonicalTimezone(a) === canonicalTimezone(b)
}

/**
 * Смещение пояса от UTC в минутах; `null`, если Intl пояс не знает.
 * Без `now` — на момент первого обращения за сессию (кэш).
 */
export function utcOffsetMinutes(timeZone: string, now?: Date): number | null {
  return zoneInfo(timeZone, now)?.offset ?? null
}

/** «UTC+3», «UTC−5» (настоящий минус, ux.md), «UTC+5:30», «UTC+0». */
export function formatUtcOffset(minutes: number): string {
  const sign = minutes < 0 ? '−' : '+'
  const abs = Math.abs(minutes)
  const hours = Math.floor(abs / 60)
  const rest = abs % 60
  return `UTC${sign}${hours}${rest ? `:${String(rest).padStart(2, '0')}` : ''}`
}

/**
 * Название пояса без смещения: русское из словаря (по имени или по каноническому имени —
 * в словаре есть и старые, и новые имена) или город из идентификатора.
 */
export function timezoneName(timeZone: string, t: Messages): string {
  const names: Readonly<Record<string, string>> = t.timezones.names
  const known = names[timeZone] ?? names[canonicalTimezone(timeZone)]
  if (known) return known
  const city = timeZone.split('/').pop() ?? timeZone
  return city.replaceAll('_', ' ')
}

/** Подпись пояса: «Москва (UTC+3)»; пояс, которого Intl не знает, — просто названием. */
export function timezoneLabel(timeZone: string, t: Messages, now?: Date): string {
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

export type TimezoneGroups = ComboboxItemGroup<ComboboxItem>[]

/**
 * Варианты списка: группа «Россия» (с запада на восток), затем остальные по смещению
 * и названию. Синонимы схлопываются в один вариант (первое встреченное имя).
 * `current` (сохранённый пояс) попадает в список, если его пояса там нет совсем, —
 * иначе поле было бы пустым; синоним уже имеющегося пояса второй строкой не добавляется
 * (выбранный вариант для него находит `findTimezoneOption`).
 */
export function timezoneOptions(
  t: Messages,
  options: { current?: string; now?: Date; zones?: readonly string[] } = {},
): TimezoneGroups {
  const { now } = options
  // Каноническое имя → имя варианта в списке.
  const byCanonical = new Map<string, string>()
  const add = (zone: string) => {
    const canonical = zoneInfo(zone, now)?.canonical ?? zone
    if (!byCanonical.has(canonical)) byCanonical.set(canonical, zone)
  }
  for (const zone of options.zones ?? supportedTimezones()) add(zone)
  if (options.current) add(options.current)

  const russian = new Set<string>(RUSSIAN_TIMEZONES)
  const listed = new Set(byCanonical.values())

  const first: ComboboxItem[] = []
  for (const zone of RUSSIAN_TIMEZONES) {
    if (listed.has(zone)) first.push({ value: zone, label: timezoneLabel(zone, t, now) })
  }

  const rest = [...listed]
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

/** Полный список поясов браузера — один раз за сессию на словарь (см. «Цена» выше). */
const allOptionsCache = new WeakMap<Messages, TimezoneGroups>()

export function allTimezoneOptions(t: Messages): TimezoneGroups {
  let groups = allOptionsCache.get(t)
  if (!groups) {
    groups = timezoneOptions(t)
    allOptionsCache.set(t, groups)
  }
  return groups
}

/** Вариант списка для пояса `timeZone` — он сам или его синоним; `null` — такого пояса нет. */
export function findTimezoneOption(groups: TimezoneGroups, timeZone: string): string | null {
  let synonym: string | null = null
  for (const group of groups) {
    for (const item of group.items) {
      if (item.value === timeZone) return item.value
      if (synonym === null && sameTimezone(item.value, timeZone)) synonym = item.value
    }
  }
  return synonym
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
