import { DEFAULT_THEME } from '@mantine/core'
import { describe, expect, it } from 'vitest'

import { theme } from '../theme'
import { pwaColors } from './pwaColors'

/** `#fff` → `#ffffff`: Mantine хранит белый коротко. */
const normalize = (hex: string) =>
  hex.length === 4
    ? `#${[...hex.slice(1)].map((c) => c + c).join('')}`.toLowerCase()
    : hex.toLowerCase()

describe('цвета манифеста PWA', () => {
  it('совпадают с фоном страницы в обеих темах', () => {
    expect(pwaColors.light).toBe(normalize(theme.white ?? DEFAULT_THEME.white))
    const dark = theme.colors?.dark ?? DEFAULT_THEME.colors.dark
    expect(pwaColors.dark).toBe(normalize(dark[7]))
  })
})
