import { Routes, Route, Navigate } from 'react-router-dom'
import { lazy, Suspense } from 'react'

import { useAuth } from './context/AuthContext'
import { usePermissions } from './context/PermissionContext'
import { getHomePath } from './config/navigation'
import { PERMISSIONS } from './config/permissions'
import ProtectedRoute from './routes/ProtectedRoute'
import PermissionGuard from './components/PermissionGuard'
import MainLayout from './components/layout/MainLayout'

import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import DashboardPage from './pages/DashboardPage'
import AssistantPage from './pages/AssistantPage'
import AIOperationsPage from './pages/AIOperationsPage'
import InventoryPage from './pages/InventoryPage'
import ApprovalsPage from './pages/ApprovalsPage'
import OrdersPage from './pages/OrdersPage'
import CustomersPage from './pages/CustomersPage'
import EmployeesPage from './pages/EmployeesPage'
import SettingsPage from './pages/SettingsPage'
import ForbiddenPage from './pages/ForbiddenPage'

const BusinessIntelligencePage = lazy(
  () => import('./pages/BusinessIntelligencePage')
)
const ReportsPage = lazy(() => import('./pages/ReportsPage'))

function HomeRedirect() {
  const { permissions } = usePermissions()

  return <Navigate to={getHomePath(permissions)} replace />
}

const forbiddenRedirect = <Navigate to="/forbidden" replace />

function App() {
  const { isAuthenticated } = useAuth()

  return (
    <Routes>
      <Route
        path="/login"
        element={
          isAuthenticated
            ? <Navigate to="/" replace />
            : <LoginPage />
        }
      />

      <Route
        path="/register"
        element={
          isAuthenticated
            ? <Navigate to="/" replace />
            : <RegisterPage />
        }
      />

      <Route element={<ProtectedRoute />}>
        <Route element={<MainLayout />}>
          <Route index element={<HomeRedirect />} />

          <Route
            path="/dashboard"
            element={
              <PermissionGuard
                permission={PERMISSIONS.DASHBOARD_VIEW}
                fallback={forbiddenRedirect}
              >
                <DashboardPage />
              </PermissionGuard>
            }
          />

          <Route path="/assistant" element={<AssistantPage />} />

          <Route
            path="/ai-operations"
            element={
              <PermissionGuard
                permission={PERMISSIONS.DASHBOARD_VIEW}
                fallback={forbiddenRedirect}
              >
                <AIOperationsPage />
              </PermissionGuard>
            }
          />

          <Route
            path="/inventory"
            element={
              <PermissionGuard
                permission={PERMISSIONS.INVENTORY_VIEW}
                fallback={forbiddenRedirect}
              >
                <InventoryPage />
              </PermissionGuard>
            }
          />

          <Route
            path="/approvals"
            element={
              <PermissionGuard
                permission={PERMISSIONS.APPROVALS_VIEW}
                fallback={forbiddenRedirect}
              >
                <ApprovalsPage />
              </PermissionGuard>
            }
          />

          <Route
            path="/orders"
            element={
              <PermissionGuard
                permission={PERMISSIONS.ORDERS_VIEW}
                fallback={forbiddenRedirect}
              >
                <OrdersPage />
              </PermissionGuard>
            }
          />

          <Route
            path="/customers"
            element={
              <PermissionGuard
                permission={PERMISSIONS.CUSTOMERS_VIEW}
                fallback={forbiddenRedirect}
              >
                <CustomersPage />
              </PermissionGuard>
            }
          />

          <Route
            path="/employees"
            element={
              <PermissionGuard
                permission={PERMISSIONS.EMPLOYEES_VIEW}
                fallback={forbiddenRedirect}
              >
                <EmployeesPage />
              </PermissionGuard>
            }
          />

          <Route
            path="/reports"
            element={
              <PermissionGuard
                permission={PERMISSIONS.REPORTS_VIEW}
                fallback={forbiddenRedirect}
              >
                <Suspense
                  fallback={
                    <div className="p-10 text-center text-sm text-slate-400">
                      Loading reports...
                    </div>
                  }
                >
                  <ReportsPage />
                </Suspense>
              </PermissionGuard>
            }
          />

          <Route
            path="/business-intelligence"
            element={
              <PermissionGuard
                permission={PERMISSIONS.ANALYTICS_VIEW}
                fallback={forbiddenRedirect}
              >
                <Suspense
                  fallback={
                    <div className="p-10 text-center text-sm text-slate-400">
                      Loading business intelligence...
                    </div>
                  }
                >
                  <BusinessIntelligencePage />
                </Suspense>
              </PermissionGuard>
            }
          />

          <Route
            path="/settings"
            element={
              <PermissionGuard
                permission={PERMISSIONS.SETTINGS_VIEW}
                fallback={forbiddenRedirect}
              >
                <SettingsPage />
              </PermissionGuard>
            }
          />

          <Route path="/forbidden" element={<ForbiddenPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Route>
    </Routes>
  )
}

export default App
