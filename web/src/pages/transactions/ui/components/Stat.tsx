import { Text } from '@mantine/core'
import type { ReactNode } from 'react'

import classes from '../TransactionsPage.module.css'

export function Stat({
  label,
  compact,
  children,
}: {
  label: string
  compact: boolean
  children: ReactNode
}) {
  return (
    <div className={compact ? classes.statInline : classes.stat}>
      <Text component="dt" size={compact ? 'sm' : 'xs'} c="dimmed">
        {label}
      </Text>
      <Text component="dd" size={compact ? 'sm' : 'lg'} fw={600} className={classes.statValue}>
        {children}
      </Text>
    </div>
  )
}
