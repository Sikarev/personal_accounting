import { Chip, Text } from '@mantine/core'
import { useId } from 'react'

import type { AccountType } from '@/shared/api'
import { useT } from '@/shared/i18n'
import type { AccountPreset } from '../../model/accountForm'
import classes from './AccountPresetChips.module.css'

/** Чипы частых вариантов нового счёта: заполняют название и тип. */
export function AccountPresetChips({
  presets,
  name,
  type,
  onSelect,
}: {
  presets: readonly AccountPreset[]
  /** Название и тип, которые сейчас в форме. */
  name: string
  type: AccountType
  onSelect: (preset: AccountPreset) => void
}) {
  const t = useT()
  const presetsLabelId = useId()
  // Чип выбран, пока название и тип совпадают с вариантом; правка названия снимает выбор.
  const presetIndex = presets.findIndex((p) => p.name === name.trim() && p.type === type)
  const applyPreset = (index: string) => {
    const preset = presets[Number(index)]
    if (preset) onSelect(preset)
  }

  return (
    <div role="group" aria-labelledby={presetsLabelId}>
      <Text id={presetsLabelId} size="sm" fw={500} mb="xs">
        {t.accounts.form.presetsLabel}
      </Text>
      <Chip.Group value={presetIndex >= 0 ? String(presetIndex) : null} onChange={applyPreset}>
        <div className={classes.chips}>
          {presets.map((preset, index) => (
            <Chip
              key={preset.label}
              value={String(index)}
              size="md"
              classNames={{ root: classes.chipRoot, label: classes.chipLabel }}
            >
              {preset.label}
            </Chip>
          ))}
        </div>
      </Chip.Group>
    </div>
  )
}
