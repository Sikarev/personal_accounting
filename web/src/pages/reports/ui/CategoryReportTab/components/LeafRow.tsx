import { Link } from 'react-router'

import type { CategoryLeaf } from '../../../model/categoryReport'
import { AmountCell } from './AmountCell'
import classes from '../../ReportsPage.module.css'

export function LeafRow({
  leaf,
  label,
  href,
  total,
  currency,
}: {
  leaf: CategoryLeaf
  label: string
  href: string | null
  total: number
  currency: string
}) {
  return (
    <tr role="row" className={classes.row} data-level="1">
      <th scope="row" role="rowheader" className={classes.nameCell}>
        <div className={classes.nameLine}>
          <span className={classes.expandSpacer} />
          {href ? (
            <Link to={href} className={classes.nameLink}>
              <span className={classes.nameClamp}>{label}</span>
            </Link>
          ) : (
            <span className={classes.nameText}>
              <span className={classes.nameClamp}>{label}</span>
            </span>
          )}
        </div>
      </th>
      <AmountCell amount={leaf.amount} total={total} currency={currency} />
    </tr>
  )
}
