import { Navigate, Outlet } from 'react-router-dom'
import { Loader2, LogOut, RefreshCw, ShieldAlert } from 'lucide-react'

import { useAuth } from '../context/AuthContext'
import { usePermissions } from '../context/PermissionContext'

const ProtectedRoute = () => {
  const { isAuthenticated, logout } = useAuth()
  const { loading, refreshing, error, refreshPermissions } = usePermissions()

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-900 px-4">
        <div className="flex items-center gap-3 text-sm text-slate-300">
          <Loader2 className="h-5 w-5 animate-spin text-violet-400" />
          Loading your workspace access...
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-900 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-950 p-8 text-center shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-500/10 text-red-400">
            <ShieldAlert size={28} />
          </div>

          <h1 className="mt-5 text-xl font-bold text-white">
            Unable to load permissions
          </h1>

          <p className="mt-2 text-sm text-slate-400">{error}</p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button
              onClick={() => void refreshPermissions()}
              disabled={refreshing}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw
                size={16}
                className={refreshing ? 'animate-spin' : ''}
              />
              {refreshing ? 'Retrying...' : 'Try again'}
            </button>

            <button
              onClick={logout}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
            >
              <LogOut size={16} />
              Log out
            </button>
          </div>
        </div>
      </div>
    )
  }

  return <Outlet />
}

export default ProtectedRoute
