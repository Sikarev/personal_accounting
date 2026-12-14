import { describe, expect, it } from 'vitest'

import { detectPreset, presetPeriod } from './period'

describe('presetPeriod', () => {
  const today = '2026-11-23'

  it('этот месяц — целиком', () => {
    expect(presetPeriod('thisMonth', today)).toEqual({ from: '2026-11-01', to: '2026-11-30' })
  })

  it('прошлый месяц', () => {
    expect(presetPeriod('lastMonth', today)).toEqual({ from: '2026-10-01', to: '2026-10-31' })
  })

  it('прошлый месяц в январе — декабрь прошлого года', () => {
    expect(presetPeriod('lastMonth', '2026-01-15')).toEqual({
      from: '2025-12-01',
      to: '2025-12-31',
    })
  })

  it('февраль високосного года', () => {
    expect(presetPeriod('thisMonth', '2028-02-10')).toEqual({
      from: '2028-02-01',
      to: '2028-02-29',
    })
    expect(presetPeriod('lastMonth', '2026-03-31')).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
    })
  })

  it('этот год', () => {
    expect(presetPeriod('thisYear', today)).toEqual({ from: '2026-01-01', to: '2026-12-31' })
  })

  it('12 месяцев — текущий и 11 предыдущих целиком', () => {
    expect(presetPeriod('last12Months', today)).toEqual({ from: '2025-12-01', to: '2026-11-30' })
    expect(presetPeriod('last12Months', '2026-12-31')).toEqual({
      from: '2026-01-01',
      to: '2026-12-31',
    })
    expect(presetPeriod('last12Months', '2026-01-15')).toEqual({
      from: '2025-02-01',
      to: '2026-01-31',
    })
    expect(presetPeriod('last12Months', '2028-02-29')).toEqual({
      from: '2027-03-01',
      to: '2028-02-29',
    })
  })

  it('всё время и свой период — без границ', () => {
    expect(presetPeriod('all', today)).toEqual({ from: null, to: null })
    expect(presetPeriod('custom', today)).toEqual({ from: null, to: null })
  })
})

describe('detectPreset', () => {
  const today = '2026-11-23'

  it('узнаёт готовые периоды', () => {
    expect(detectPreset({ from: null, to: null }, today)).toBe('all')
    expect(detectPreset({ from: '2026-11-01', to: '2026-11-30' }, today)).toBe('thisMonth')
    expect(detectPreset({ from: '2026-10-01', to: '2026-10-31' }, today)).toBe('lastMonth')
    expect(detectPreset({ from: '2026-01-01', to: '2026-12-31' }, today)).toBe('thisYear')
  })

  it('12 месяцев узнаются, только если вариант есть в списке', () => {
    const period = { from: '2025-12-01', to: '2026-11-30' }
    // В ленте такого варианта нет — свой период.
    expect(detectPreset(period, today)).toBe('custom')
    expect(detectPreset(period, today, ['thisMonth', 'last12Months', 'custom'])).toBe(
      'last12Months',
    )
    expect(
      detectPreset({ from: '2026-01-01', to: '2026-12-31' }, today, ['thisMonth', 'custom']),
    ).toBe('custom')
  })

  it('остальное — свой период', () => {
    expect(detectPreset({ from: '2026-11-01', to: '2026-11-15' }, today)).toBe('custom')
    expect(detectPreset({ from: '2026-11-01', to: null }, today)).toBe('custom')
    // Период считается от «сегодня»: ссылка на ноябрь в декабре — «Прошлый месяц»,
    // ссылка на октябрь в декабре — свой период.
    expect(detectPreset({ from: '2026-11-01', to: '2026-11-30' }, '2026-12-01')).toBe('lastMonth')
    expect(detectPreset({ from: '2026-10-01', to: '2026-10-31' }, '2026-12-01')).toBe('custom')
  })
})
