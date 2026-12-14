import { Notifications } from '@mantine/notifications'

import { useMobileLayout } from '@/shared/lib/useMobileLayout'
import classes from './AppNotifications.module.css'

export function AppNotifications() {
  const mobile = useMobileLayout()
  // В мобильной раскладке тосты сверху по центру: снизу их закрывала бы клавиатура —
  // после сохранения в быстром вводе фокус возвращается в сумму, и клавиатура остаётся
  // поднятой. На desktop — в правом нижнем углу, не перекрывая контент.
  return (
    <Notifications
      position={mobile ? 'top-center' : 'bottom-right'}
      classNames={{ root: mobile ? classes.belowSafeArea : undefined }}
    />
  )
}
