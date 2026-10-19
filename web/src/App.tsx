import { Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/layout/AppLayout'
import { ProtectedRoute } from './components/ProtectedRoute'
import { PublicOnlyRoute } from './components/PublicOnlyRoute'
import { AdminOnly, OwnerArea } from './components/RoleGate'
import { AdminPage } from './pages/admin/AdminPage'
import { FarmProvider } from './context/FarmProvider'
import { NotificationProvider } from './context/NotificationProvider'
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage'
import { AccountRulesPage } from './pages/auth/AccountRulesPage'
import { LoginPage } from './pages/auth/LoginPage'
import { SignUpPage } from './pages/auth/SignUpPage'
import { DashboardPage } from './pages/dashboard/DashboardPage'
import { SowAnalyticsPage } from './pages/analytics/SowAnalyticsPage'
import { GestationPage } from './pages/gestation/GestationPage'
import { SowDetailsPage } from './pages/sows/SowDetailsPage'
import { SowManagementPage } from './pages/sows/SowManagementPage'
import { BoarDetailsPage } from './pages/boars/BoarDetailsPage'
import { CalendarPage } from './pages/calendar/CalendarPage'
import { TasksPage } from './pages/tasks/TasksPage'
import { SowConditionPage } from './pages/sowCondition/SowConditionPage'
import { CarePage } from './pages/care/CarePage'
import { CaretakersPage } from './pages/caretakers/CaretakersPage'
import { SettingsPage } from './pages/settings/SettingsPage'

export default function App() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <PublicOnlyRoute>
            <LoginPage />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/signup"
        element={
          <PublicOnlyRoute>
            <SignUpPage />
          </PublicOnlyRoute>
        }
      />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/account-rules" element={<AccountRulesPage />} />

      <Route
        element={
          <ProtectedRoute>
            <OwnerArea>
              <FarmProvider>
                <NotificationProvider>
                  <AppLayout />
                </NotificationProvider>
              </FarmProvider>
            </OwnerArea>
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/sows" element={<SowManagementPage />} />
        <Route path="/sows/:id" element={<SowDetailsPage />} />
        <Route path="/boars/:id" element={<BoarDetailsPage />} />
        <Route path="/gestation" element={<GestationPage />} />
        <Route path="/calendar" element={<CalendarPage />} />
        <Route path="/tasks" element={<TasksPage />} />
        <Route path="/sow-condition" element={<SowConditionPage />} />
        <Route path="/care" element={<CarePage />} />
        <Route path="/caretaker" element={<CaretakersPage />} />
        <Route path="/analytics" element={<SowAnalyticsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>

      {/* The Sow2Track team's account help desk. */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute>
            <AdminOnly>
              <AdminPage />
            </AdminOnly>
          </ProtectedRoute>
        }
      />

      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}
