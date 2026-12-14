import { TextInput } from '@mantine/core'
import { useDebouncedCallback } from '@mantine/hooks'
import { IconSearch } from '@tabler/icons-react'
import { useState } from 'react'

import { useT } from '@/shared/i18n'
import { icons } from '@/theme'
import { SEARCH_FIELD } from '../../model/focusTargets'
import type { SetFilters } from '../../model/types'

/** Задержка поиска: запрос уходит, когда пользователь перестал печатать. */
const SEARCH_DEBOUNCE_MS = 300

/**
 * Поле поиска: текст — своё состояние, в адрес он уходит с задержкой, когда ввод затих
 * (запрос к API — по адресу). Привязать поле прямо к адресу нельзя: адрес обновляется
 * не мгновенно, и при быстром наборе буквы терялись бы.
 *
 * Снаружи поиск меняют крестик на чипе и «Сбросить» — тогда поле пересоздаётся с новым
 * значением (`SearchState.epoch` — ключ), а недописанный ввод не уйдёт в адрес.
 */
export function SearchField({ initial, onChange }: { initial: string; onChange: SetFilters }) {
  const t = useT()
  const [value, setValue] = useState(initial)
  const commit = useDebouncedCallback((q: string) => onChange({ q }), SEARCH_DEBOUNCE_MS)
  return (
    <TextInput
      type="search"
      size="md"
      label={t.feed.filters.search}
      value={value}
      onChange={(e) => {
        setValue(e.currentTarget.value)
        commit(e.currentTarget.value)
      }}
      leftSection={<IconSearch size={icons.size.md} stroke={icons.stroke} />}
      maxLength={200}
      {...{ [SEARCH_FIELD]: true }}
    />
  )
}
