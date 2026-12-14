import { Group, Paper, Skeleton, VisuallyHidden } from '@mantine/core'

import { useT } from '@/shared/i18n'
import layout from '../accounts.module.css'
import classes from './AccountsSkeleton.module.css'

const NAME_WIDTHS = ['48%', '62%', '36%']
const AMOUNT_WIDTHS = ['5rem', '4rem', '4.5rem']

/** Скелетон в форме экрана: итог и одна группа из трёх счетов. */
export function AccountsSkeleton() {
  const t = useT()
  return (
    <div role="status" aria-live="polite" className={layout.stack}>
      <VisuallyHidden>{t.common.loading}</VisuallyHidden>
      <Paper withBorder radius="lg" p="md" aria-hidden>
        <Skeleton className={classes.label} radius="sm" />
        <Skeleton className={classes.total} radius="sm" mt="sm" />
      </Paper>
      <div className={layout.group} aria-hidden>
        <Skeleton className={classes.heading} radius="sm" />
        <Paper withBorder radius="lg" className={layout.listCard}>
          {NAME_WIDTHS.map((width, i) => (
            <Group key={width} className={classes.row} wrap="nowrap" gap="md">
              <Skeleton circle className={classes.mark} />
              <div className={classes.text}>
                <Skeleton className={classes.name} w={width} radius="sm" />
                <Skeleton className={classes.type} w="20%" radius="sm" mt="xs" />
              </div>
              <Skeleton className={classes.name} w={AMOUNT_WIDTHS[i]} radius="sm" />
            </Group>
          ))}
        </Paper>
      </div>
    </div>
  )
}
