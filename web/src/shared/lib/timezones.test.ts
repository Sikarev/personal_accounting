import { describe, expect, it } from 'vitest'

import { ru as t } from '@/shared/i18n/ru'
import {
  allTimezoneOptions,
  canonicalTimezone,
  filterTimezones,
  findTimezoneOption,
  sameTimezone,
  formatUtcOffset,
  timezoneLabel,
  timezoneName,
  timezoneOptions,
  utcOffsetMinutes,
} from './timezones'

// Зимний момент: у поясов с летним временем смещение — зимнее.
const WINTER = new Date('2026-01-15T12:00:00Z')
const SUMMER = new Date('2026-07-15T12:00:00Z')

describe('utcOffsetMinutes', () => {
  it.each([
    ['Europe/Moscow', 180],
    ['Asia/Kolkata', 330],
    ['America/New_York', -300],
    ['UTC', 0],
    ['Europe/London', 0],
  ])('%s → %i', (zone, minutes) => {
    expect(utcOffsetMinutes(zone, WINTER)).toBe(minutes)
  })

  it('летнее время учитывается', () => {
    expect(utcOffsetMinutes('America/New_York', SUMMER)).toBe(-240)
  })

  it('неизвестный пояс — null, а не исключение', () => {
    expect(utcOffsetMinutes('Mars/Olympus', WINTER)).toBeNull()
  })
})

describe('formatUtcOffset', () => {
  it.each([
    [180, 'UTC+3'],
    [0, 'UTC+0'],
    [-300, 'UTC−5'],
    [330, 'UTC+5:30'],
    [-210, 'UTC−3:30'],
  ])('%i → %s', (minutes, text) => {
    expect(formatUtcOffset(minutes)).toBe(text)
  })
})

describe('timezoneLabel', () => {
  it('русское название из словаря и смещение', () => {
    expect(timezoneLabel('Europe/Moscow', t, WINTER)).toBe('Москва (UTC+3)')
    expect(timezoneLabel('Asia/Novosibirsk', t, WINTER)).toBe('Новосибирск (UTC+7)')
  })

  it('без названия в словаре — город из идентификатора', () => {
    expect(timezoneName('America/Argentina/Buenos_Aires', t)).toBe('Буэнос-Айрес')
    expect(timezoneLabel('America/Indiana/Knox', t, WINTER)).toBe('Knox (UTC−6)')
    expect(timezoneLabel('Pacific/Port_Moresby', t, WINTER)).toBe('Port Moresby (UTC+10)')
  })

  it('пояс, которого Intl не знает, — без смещения', () => {
    expect(timezoneLabel('Mars/Olympus_Mons', t, WINTER)).toBe('Olympus Mons')
  })
})

describe('timezoneOptions', () => {
  const zones = ['Europe/Moscow', 'Asia/Tokyo', 'Europe/Kaliningrad', 'America/New_York', 'UTC']

  it('сначала Россия с запада на восток, потом остальные по смещению', () => {
    const groups = timezoneOptions(t, { zones, now: WINTER })
    expect(groups.map((g) => g.group)).toEqual([t.timezones.groupRussia, t.timezones.groupOther])
    expect(groups[0]!.items.map((i) => i.value)).toEqual(['Europe/Kaliningrad', 'Europe/Moscow'])
    expect(groups[1]!.items.map((i) => i.value)).toEqual(['America/New_York', 'UTC', 'Asia/Tokyo'])
  })

  it('сохранённый пояс, которого нет в списке браузера, добавляется', () => {
    const groups = timezoneOptions(t, { zones, current: 'Europe/Kiev', now: WINTER })
    const values = groups.flatMap((g) => g.items.map((i) => i.value))
    expect(values).toContain('Europe/Kiev')
  })

  it('пустая группа не показывается', () => {
    const groups = timezoneOptions(t, { zones: ['Asia/Tokyo'], now: WINTER })
    expect(groups.map((g) => g.group)).toEqual([t.timezones.groupOther])
  })
})

// Синонимы IANA: V8 (Chrome, Node) знает только старые имена, Firefox — новые.
describe('синонимы поясов', () => {
  it('Kyiv и Kiev — один пояс', () => {
    expect(sameTimezone('Europe/Kyiv', 'Europe/Kiev')).toBe(true)
    expect(sameTimezone('Europe/Kyiv', 'Europe/Moscow')).toBe(false)
    expect(canonicalTimezone('Europe/Kyiv')).toBe(canonicalTimezone('Europe/Kiev'))
  })

  it('неизвестный пояс — как есть', () => {
    expect(canonicalTimezone('Mars/Olympus')).toBe('Mars/Olympus')
  })

  it('русские названия и по старым, и по новым именам', () => {
    for (const zone of ['Asia/Kolkata', 'Asia/Calcutta'])
      expect(timezoneName(zone, t)).toBe('Индия')
    for (const zone of ['Asia/Ho_Chi_Minh', 'Asia/Saigon']) {
      expect(timezoneName(zone, t)).toBe('Хошимин')
    }
    expect(timezoneName('America/Buenos_Aires', t)).toBe('Буэнос-Айрес')
    expect(timezoneName('Europe/Kiev', t)).toBe('Киев')
  })

  it('сохранённый синоним не добавляет вторую строку', () => {
    const groups = timezoneOptions(t, {
      zones: ['Europe/Moscow', 'Europe/Kiev'],
      current: 'Europe/Kyiv',
      now: WINTER,
    })
    const values = groups.flatMap((g) => g.items.map((i) => i.value))
    expect(values).toEqual(['Europe/Moscow', 'Europe/Kiev'])
    expect(findTimezoneOption(groups, 'Europe/Kyiv')).toBe('Europe/Kiev')
    expect(findTimezoneOption(groups, 'Europe/Moscow')).toBe('Europe/Moscow')
    expect(findTimezoneOption(groups, 'Asia/Tokyo')).toBeNull()
  })

  it('полный список браузера: без дублей, «Индия» находится', () => {
    const groups = allTimezoneOptions(t)
    const values = groups.flatMap((g) => g.items.map((i) => i.value))
    const canonical = values.map(canonicalTimezone)
    expect(new Set(canonical).size).toBe(canonical.length)
    expect(allTimezoneOptions(t)).toBe(groups)
    const india = filterTimezones({ options: groups, search: 'индия', limit: Infinity })
    expect(india.length).toBeGreaterThan(0)
  })
})

describe('filterTimezones', () => {
  const options = timezoneOptions(t, {
    zones: ['Europe/Moscow', 'Asia/Yekaterinburg', 'America/New_York'],
    now: WINTER,
  })
  const found = (search: string) =>
    filterTimezones({ options, search, limit: Infinity }).flatMap((o) =>
      'group' in o ? o.items.map((i) => i.value) : [o.value],
    )

  it('по-русски без учёта регистра', () => {
    expect(found('москва')).toEqual(['Europe/Moscow'])
  })

  it('по идентификатору с пробелом вместо подчёркивания', () => {
    expect(found('new york')).toEqual(['America/New_York'])
    expect(found('Asia/Yekat')).toEqual(['Asia/Yekaterinburg'])
  })

  it('по смещению', () => {
    expect(found('+5')).toEqual(['Asia/Yekaterinburg'])
  })
})
