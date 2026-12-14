import { lazy } from 'react'
import { Route, Routes } from 'react-router'

import { RedirectIfAuthenticated } from '@/features/auth/ui/RedirectIfAuthenticated'
import { RequireAuth } from '@/features/auth/ui/RequireAuth'
import { AuthPage } from '@/pages/auth/ui/AuthPage'
import { ConfirmEmailPage } from '@/pages/auth/ui/ConfirmEmailPage'
import { ForgotPasswordPage } from '@/pages/auth/ui/ForgotPasswordPage'
import { ResetPasswordPage } from '@/pages/auth/ui/ResetPasswordPage'
import { VerifyEmailPage } from '@/pages/auth/ui/VerifyEmailPage'
import { HomePage } from '@/pages/home/ui/HomePage'
import { LegalPage } from '@/pages/legal/ui/LegalPage'
import { MorePage } from '@/pages/more/ui/MorePage'
import { NotFoundPage } from '@/pages/not-found/ui/NotFoundPage'
import { SettingsPage } from '@/pages/settings/ui/SettingsPage'
import { paths } from '@/shared/navigation/paths'
import { ReportsRedirect } from './components/ReportsRedirect'
import { AppLayout } from './layout/AppLayout'
import { RouteBoundary } from './layout/RouteBoundary'

// Лёгкие экраны грузятся вместе с оболочкой. Тяжёлые — отдельным чанком по маршруту
// (React.lazy), чтобы не тратить бюджет JS первой загрузки (ux.md, раздел 8):
// «Счета» и «Категории» — с перетаскиванием (@dnd-kit) и формами, «Операции» — с лентой
// и фильтрами, «Отчёты» — с библиотекой графиков (@mantine/charts и recharts — только
// в чанке отчётов), «Данные» — редкий экран экспорта, «Профиль» — с формами и списком
// часовых поясов, «Семья» — участники и приглашения. Загрузку и ошибку загрузки чанка
// обрабатывает RouteBoundary — для всех ленивых экранов сразу, свой Suspense не нужен.
const AccountsPage = lazy(() =>
  import('@/pages/accounts/ui/AccountsPage').then((m) => ({ default: m.AccountsPage })),
)

const CategoriesPage = lazy(() =>
  import('@/pages/settings/categories/ui/CategoriesPage').then((m) => ({
    default: m.CategoriesPage,
  })),
)

const DataPage = lazy(() =>
  import('@/pages/settings/data/ui/DataPage').then((m) => ({ default: m.DataPage })),
)

// Экран приглашения открывают редко и по ссылке — отдельным чанком, хоть он и публичный.
const InvitePage = lazy(() =>
  import('@/pages/invite/ui/InvitePage').then((m) => ({ default: m.InvitePage })),
)

const FamilyPage = lazy(() =>
  import('@/pages/settings/family/ui/FamilyPage').then((m) => ({ default: m.FamilyPage })),
)

const ProfilePage = lazy(() =>
  import('@/pages/settings/profile/ui/ProfilePage').then((m) => ({ default: m.ProfilePage })),
)

const TransactionsPage = lazy(() =>
  import('@/pages/transactions/ui/TransactionsPage').then((m) => ({
    default: m.TransactionsPage,
  })),
)

const ReportsPage = lazy(() =>
  import('@/pages/reports/ui/ReportsPage').then((m) => ({ default: m.ReportsPage })),
)

// Публичные страницы (вход, восстановление пароля, документы) — вне оболочки.
// Их список для обработки 401 — `isPublicPath` в shared/navigation/paths.ts; новый публичный маршрут
// добавляется и туда.
export function App() {
  return (
    <Routes>
      <Route element={<RedirectIfAuthenticated />}>
        <Route path={paths.login} element={<AuthPage mode="login" />} />
        <Route path={paths.register} element={<AuthPage mode="register" />} />
      </Route>
      <Route path={paths.forgotPassword} element={<ForgotPasswordPage />} />
      <Route path={paths.resetPassword} element={<ResetPasswordPage />} />
      <Route path={paths.verifyEmail} element={<VerifyEmailPage />} />
      <Route path={paths.confirmEmail} element={<ConfirmEmailPage />} />
      {/* Приглашение открывают и гость, и вошедший — экран сам решает, что предложить.
          RouteBoundary — загрузка и ошибка загрузки ленивого чанка. */}
      <Route element={<RouteBoundary />}>
        <Route path={paths.invite} element={<InvitePage />} />
      </Route>
      <Route path={paths.legalPrivacy} element={<LegalPage doc="privacy" />} />
      <Route path={paths.legalTerms} element={<LegalPage doc="terms" />} />

      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          {/* Внутри оболочки: при ошибке загрузки экрана меню остаётся на месте. */}
          <Route element={<RouteBoundary />}>
            <Route path={paths.home} element={<HomePage />} />
            <Route path={paths.transactions} element={<TransactionsPage />} />
            <Route path={paths.reports} element={<ReportsRedirect />} />
            <Route path={paths.reportsCategories} element={<ReportsPage tab="categories" />} />
            <Route path={paths.reportsMonthly} element={<ReportsPage tab="monthly" />} />
            <Route path={paths.reportsBalance} element={<ReportsPage tab="balance" />} />
            <Route path={paths.accounts} element={<AccountsPage />} />
            <Route path={paths.settings} element={<SettingsPage />} />
            <Route path={paths.settingsCategories} element={<CategoriesPage />} />
            <Route path={paths.settingsData} element={<DataPage />} />
            <Route path={paths.settingsFamily} element={<FamilyPage />} />
            <Route path={paths.settingsProfile} element={<ProfilePage />} />
            <Route path={paths.more} element={<MorePage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Route>
    </Routes>
  )
}
