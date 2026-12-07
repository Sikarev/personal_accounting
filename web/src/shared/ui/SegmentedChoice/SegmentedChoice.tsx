import { useId, type ReactNode } from 'react'

import classes from './SegmentedChoice.module.css'

export type SegmentedChoiceOption<T extends string> = { value: T; label: ReactNode }

export type SegmentedChoiceProps<T extends string> = {
  value: T
  onChange: (value: T) => void
  options: readonly SegmentedChoiceOption<T>[]
  /** Доступное имя группы: `aria-label`… */
  'aria-label'?: string
  /** …или id видимого заголовка (`aria-labelledby`). */
  'aria-labelledby'?: string
}

/**
 * Выбор одного варианта из нескольких: группа радиокнопок в виде сегментов
 * (тема оформления в профиле, «Расход / Доход / Перевод» — `KindSwitch`, «Расходы / Доходы»
 * в отчётах и категориях). Свой, а не `SegmentedControl` Mantine — у того при шрифте 200 % на 375 px
 * слова рвутся по буквам, здесь сегмент целиком переносится на следующую строку.
 *
 * Клавиатура — как у радиокнопок: Tab заходит в группу, стрелки переключают.
 */
export function SegmentedChoice<T extends string>({
  value,
  onChange,
  options,
  ...aria
}: SegmentedChoiceProps<T>) {
  const name = useId()
  return (
    <div role="radiogroup" {...aria} className={classes.root}>
      {options.map((option) => (
        <label
          key={option.value}
          className={classes.item}
          data-active={option.value === value || undefined}
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
            className={classes.input}
          />
          {option.label}
        </label>
      ))}
    </div>
  )
}
