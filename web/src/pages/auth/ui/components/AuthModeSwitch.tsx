import { Link, useLocation } from 'react-router'

import { useT } from '@/shared/i18n'
import { paths } from '@/shared/navigation/paths'
import type { AuthMode } from '../../model/authForm'
import classes from './AuthModeSwitch.module.css'

/** Переключатель «Вход / Регистрация» — две ссылки в виде сегментов. */
export function AuthModeSwitch({ mode, onSwitch }: { mode: AuthMode; onSwitch: () => void }) {
  const t = useT()
  const location = useLocation()
  return (
    <nav aria-label={t.auth.modeLabel} className={classes.switch}>
      {(['login', 'register'] as const).map((m) => (
        <Link
          key={m}
          // Параметры (в том числе next) сохраняются: после регистрации тоже вернёмся туда.
          to={{ pathname: m === 'login' ? paths.login : paths.register, search: location.search }}
          replace
          className={classes.switchItem}
          data-active={m === mode || undefined}
          aria-current={m === mode ? 'page' : undefined}
          onClick={m === mode ? undefined : onSwitch}
        >
          {m === 'login' ? t.auth.login.tab : t.auth.register.tab}
        </Link>
      ))}
    </nav>
  )
}
