import { matchPath } from 'react-router'

/** Адреса экранов. Ссылки строим только через эти константы. */
export const paths = {
  home: '/',
  transactions: '/transactions',
  reports: '/reports',
  // Вкладки отчётов; `/reports` перенаправляет на первую.
  reportsCategories: '/reports/categories',
  reportsMonthly: '/reports/monthly',
  reportsBalance: '/reports/balance',
  accounts: '/accounts',
  settings: '/settings',
  settingsCategories: '/settings/categories',
  settingsProfile: '/settings/profile',
  settingsData: '/settings/data',
  settingsFamily: '/settings/family',
  more: '/more',
  login: '/login',
  register: '/register',
  forgotPassword: '/forgot-password',
  resetPassword: '/reset-password',
  verifyEmail: '/verify-email',
  confirmEmail: '/confirm-email',
  invite: '/invite',
  legalPrivacy: '/legal/privacy',
  legalTerms: '/legal/terms',
} as const

/**
 * Страницы, доступные без входа (маршруты вне `RequireAuth` в App.tsx). На них 401 от API
 * не уводит на экран входа: иначе экран входа (он сам спрашивает `/me`) зациклился бы.
 * Новый публичный маршрут добавляется и сюда.
 */
export const publicPaths: readonly string[] = [
  paths.login,
  paths.register,
  paths.forgotPassword,
  paths.resetPassword,
  paths.verifyEmail,
  paths.confirmEmail,
  paths.invite,
  paths.legalPrivacy,
  paths.legalTerms,
]

/**
 * Публичная ли страница. Сравнение — тем же `matchPath`, которым роутер выбирает маршрут:
 * он, как и роутер, не различает регистр и принимает завершающий `/` (`/LOGIN`,
 * `/verify-email/`). Буквальное сравнение строк сочло бы такие адреса защищёнными,
 * и 401 от `/me` увёл бы со страницы подтверждения на вход.
 */
export function isPublicPath(pathname: string): boolean {
  return publicPaths.some((path) => matchPath({ path, caseSensitive: false, end: true }, pathname))
}

/** Адрес экрана входа, после которого пользователь вернётся на `next`. */
export function loginPath(next?: string): string {
  if (!next || next === paths.home) return paths.login
  return `${paths.login}?${new URLSearchParams({ next })}`
}

/**
 * Параметры входа и регистрации по приглашению: `invite=1` — регистрация сразу в семью,
 * `next` — куда вернуться после входа (к приглашению). Самого токена в адресе нет (техдолг
 * №55): экран приглашения сохранил его в `sessionStorage` вкладки (`useLinkToken`), оттуда
 * его берут и регистрация, и экран приглашения после входа. Переключатель «Вход /
 * Регистрация» сохраняет параметры, поэтому режим приглашения не теряется.
 */
export const inviteAuthSearch = `?${new URLSearchParams({ invite: '1', next: paths.invite })}`
