import { lazy } from 'react'
import { Route, Routes } from 'react-router-dom'
import { Layout } from './components/layout/Layout'
import { AdminRoute, ProtectedRoute } from './components/ProtectedRoute'
import { LandingPage } from './pages/LandingPage'

const ExplorePage = lazy(() =>
  import('./pages/ExplorePage').then((module) => ({ default: module.ExplorePage })),
)
const ProductDetailPage = lazy(() =>
  import('./pages/ProductDetailPage').then((module) => ({ default: module.ProductDetailPage })),
)
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((module) => ({ default: module.LoginPage })),
)
const RegisterPage = lazy(() =>
  import('./pages/RegisterPage').then((module) => ({ default: module.RegisterPage })),
)
const ForgotPasswordPage = lazy(() =>
  import('./pages/ForgotPasswordPage').then((module) => ({ default: module.ForgotPasswordPage })),
)
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((module) => ({ default: module.ProfilePage })),
)
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((module) => ({ default: module.SettingsPage })),
)
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((module) => ({ default: module.DashboardPage })),
)
const MyListingsPage = lazy(() =>
  import('./pages/MyListingsPage').then((module) => ({ default: module.MyListingsPage })),
)
const CreateListingPage = lazy(() =>
  import('./pages/CreateListingPage').then((module) => ({ default: module.CreateListingPage })),
)
const EditListingPage = lazy(() =>
  import('./pages/EditListingPage').then((module) => ({ default: module.EditListingPage })),
)
const IncomingRequestsPage = lazy(() =>
  import('./pages/RequestsPage').then((module) => ({ default: module.IncomingRequestsPage })),
)
const OutgoingRequestsPage = lazy(() =>
  import('./pages/RequestsPage').then((module) => ({ default: module.OutgoingRequestsPage })),
)
const ActiveExchangesPage = lazy(() =>
  import('./pages/ExchangesPage').then((module) => ({ default: module.ActiveExchangesPage })),
)
const CompletedExchangesPage = lazy(() =>
  import('./pages/ExchangesPage').then((module) => ({ default: module.CompletedExchangesPage })),
)
const ExchangeDetailPage = lazy(() =>
  import('./pages/ExchangeDetailPage').then((module) => ({ default: module.ExchangeDetailPage })),
)
const ChatInboxPage = lazy(() =>
  import('./pages/ChatInboxPage').then((module) => ({ default: module.ChatInboxPage })),
)
const ConversationPage = lazy(() =>
  import('./pages/ConversationPage').then((module) => ({ default: module.ConversationPage })),
)
const NotificationsPage = lazy(() =>
  import('./pages/NotificationsPage').then((module) => ({ default: module.NotificationsPage })),
)
const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((module) => ({ default: module.AdminPage })),
)
const ReportPage = lazy(() =>
  import('./pages/ReportPage').then((module) => ({ default: module.ReportPage })),
)
const InfoPage = lazy(() =>
  import('./pages/InfoPage').then((module) => ({ default: module.InfoPage })),
)
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((module) => ({ default: module.NotFoundPage })),
)

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<LandingPage />} />
        <Route path="explore" element={<ExplorePage />} />
        <Route path="products/:id" element={<ProductDetailPage />} />
        <Route path="users/:id" element={<ProfilePage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="forgot-password" element={<ForgotPasswordPage />} />
        <Route path="reset-password" element={<ForgotPasswordPage />} />
        <Route path="terms" element={<InfoPage kind="terms" />} />
        <Route path="privacy" element={<InfoPage kind="privacy" />} />
        <Route path="safety" element={<InfoPage kind="safety" />} />
        <Route path="support" element={<InfoPage kind="support" />} />

        <Route element={<ProtectedRoute />}>
          <Route path="listings/new" element={<CreateListingPage />} />
          <Route path="listings/:id/edit" element={<EditListingPage />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="dashboard/listings" element={<MyListingsPage />} />
          <Route path="dashboard/requests/incoming" element={<IncomingRequestsPage />} />
          <Route path="dashboard/requests/outgoing" element={<OutgoingRequestsPage />} />
          <Route path="dashboard/exchanges/active" element={<ActiveExchangesPage />} />
          <Route path="dashboard/exchanges/completed" element={<CompletedExchangesPage />} />
          <Route path="exchanges/:id" element={<ExchangeDetailPage />} />
          <Route path="chat" element={<ChatInboxPage />} />
          <Route path="chat/:id" element={<ConversationPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="settings/profile" element={<SettingsPage />} />
          <Route path="report" element={<ReportPage />} />
        </Route>

        <Route element={<AdminRoute />}>
          <Route path="admin" element={<AdminPage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
