import { Text } from '@mantine/core'

import classes from '../../components/TrendTable.module.css'

/**
 * Подпись колонки внутри ячейки — видна только в узком блоке, где строка таблицы
 * становится карточкой. Для диктора есть заголовок колонки, поэтому подпись скрыта.
 */
export function CellLabel({ children }: { children: string }) {
  return (
    <Text component="span" size="xs" c="dimmed" className={classes.cellLabel} aria-hidden>
      {children}
    </Text>
  )
}
