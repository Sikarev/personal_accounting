import { useOnline } from '../../shared/lib/network'
import { OfflineBanner } from '../../shared/ui'
import classes from './NetworkBanner.module.css'

/**
 * Плашка «Нет соединения» на всех экранах — в оболочке и на публичных страницах (вход,
 * приглашение и т. п.): стоит в `AppProviders` после всех маршрутов.
 *
 * Живая область `role="status"` есть в DOM всегда, меняется только её содержимое: так
 * диктор надёжно объявляет появление плашки (область, вставленная вместе с текстом,
 * зачитывается не всеми). Фокус плашка не забирает и кнопок не содержит.
 */
export function NetworkBanner() {
  const online = useOnline()
  return (
    <div role="status" className={classes.region}>
      {!online && (
        <div className={classes.banner}>
          <OfflineBanner />
        </div>
      )}
    </div>
  )
}
