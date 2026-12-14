import { useThemeColorMeta } from '../themeColor'

/** Цвет строки состояния по выбранной теме (только приложение: в Storybook меток нет). */
export function ThemeColorMeta() {
  useThemeColorMeta()
  return null
}
