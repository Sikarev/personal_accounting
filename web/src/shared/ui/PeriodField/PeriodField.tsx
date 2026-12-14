import { NativeSelect } from '@mantine/core'
import { useState } from 'react'

import { useT } from '@/shared/i18n'
import { detectPreset, presetPeriod, type Period, type PeriodPreset } from '@/shared/lib/period'
import { DateField } from './components/DateField'
import classes from './PeriodField.module.css'

export type PeriodFieldProps = {
  /** Текущие границы (`null` — без границы). */
  value: Period
  /** Новые границы — только изменившиеся. */
  onChange: (patch: Partial<Period>) => void
  /** «Сегодня» пользователя (`useToday()`): от него считаются готовые периоды. */
  today: string
  /** Какие варианты предлагать, по порядку. */
  presets: readonly PeriodPreset[]
  /**
   * Вариант по умолчанию: к нему период возвращают снаружи (крестик на чипе, «Сбросить
   * всё») — тогда поля дат прячутся. Лента — «Всё время», отчёты — «Этот месяц»
   * (по категориям) или «12 месяцев» (по месяцам, баланс).
   */
  defaultPreset: PeriodPreset
  /**
   * Границы обязательны (отчёты): очищенное поле даты возвращает прежнее значение,
   * а не снимает границу.
   */
  required?: boolean
}

/**
 * Период: готовые варианты и «Свой период» — два нативных поля даты (на телефоне —
 * системный календарь, без своей библиотеки дат). Границы считаются от «сегодня»
 * пользователя (`useToday()`), не от часов браузера. Общий для ленты и отчётов.
 */
export function PeriodField({
  value: period,
  onChange,
  today,
  presets,
  defaultPreset,
  required = false,
}: PeriodFieldProps) {
  const t = useT()
  const detected = detectPreset(period, today, presets)
  // «Свой период» выбран, а даты ещё пустые (или совпали с готовым вариантом): поля дат
  // остаются на экране, пока пользователь не выберет другой вариант.
  const [customChosen, setCustomChosen] = useState(detected === 'custom')
  // Период сбросили снаружи (крестик на чипе, «Сбросить всё») — поля дат прячутся.
  const [lastDetected, setLastDetected] = useState(detected)
  if (detected !== lastDetected) {
    setLastDetected(detected)
    if (detected === defaultPreset) setCustomChosen(false)
  }
  const value: PeriodPreset = customChosen ? 'custom' : detected

  const choose = (preset: PeriodPreset) => {
    setCustomChosen(preset === 'custom')
    // «Свой период» начинается с текущих границ: из «Этого месяца» удобно поправить день.
    if (preset !== 'custom') onChange(presetPeriod(preset, today))
  }

  // Начало позже конца — меняем местами: иначе выборка молча опустела бы. Сюда приходят
  // только законченные даты (DateField), поэтому перестановка не ломает набор.
  const setFrom = (from: string | null) =>
    from && period.to && from > period.to
      ? onChange({ from: period.to, to: from })
      : onChange({ from })
  const setTo = (to: string | null) =>
    to && period.from && to < period.from
      ? onChange({ from: to, to: period.from })
      : onChange({ to })

  return (
    <div className={classes.period}>
      <NativeSelect
        size="md"
        label={t.feed.filters.period}
        value={value}
        onChange={(e) => choose(e.currentTarget.value as PeriodPreset)}
        data={presets.map((preset) => ({
          value: preset,
          label: t.feed.filters.periods[preset],
        }))}
      />
      {value === 'custom' && (
        <div role="group" aria-label={t.feed.filters.customLabel} className={classes.dates}>
          <DateField
            label={t.feed.filters.from}
            value={period.from}
            onCommit={setFrom}
            required={required}
          />
          <DateField
            label={t.feed.filters.to}
            value={period.to}
            onCommit={setTo}
            required={required}
          />
        </div>
      )}
    </div>
  )
}
