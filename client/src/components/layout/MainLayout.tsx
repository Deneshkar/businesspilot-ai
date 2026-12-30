import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { RefreshCw, ShieldAlert, X } from 'lucide-react'

import { usePermissions } from '../../context/PermissionContext'
import Sidebar from './Sidebar'
import Header from './Header'

function MainLayout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const {
    forbiddenMessage,
    clearForbiddenMessage,
    refreshPermissions,
    refreshing,
  } = usePermissions()

  return (
    <div className="flex min-h-screen bg-slate-900">
      <Sidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          onMenuClick={() => setIsSidebarOpen(true)}
        />

        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="mx-auto w-full max-w-7xl">
            {forbiddenMessage && (
              <div className="mb-5 flex flex-col gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <ShieldAlert
                    size={20}
                    className="mt-0.5 shrink-0 text-red-400"
                  />

                  <div>
                    <p className="text-sm font-semibold text-red-200">
                      Access denied
                    </p>
                    <p className="mt-0.5 text-sm text-red-200/80">
                      {forbiddenMessage}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2 self-end sm:self-auto">
                  <button
                    onClick={() => void refreshPermissions()}
                    disabled={refreshing}
                    className="inline-flex items-center gap-2 rounded-lg border border-red-400/30 px-3 py-2 text-xs font-medium text-red-100 transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <RefreshCw
                      size={14}
                      className={refreshing ? 'animate-spin' : ''}
                    />
                    Refresh access
                  </button>

                  <button
                    onClick={clearForbiddenMessage}
                    className="rounded-lg p-2 text-red-300 transition hover:bg-red-500/20 hover:text-white"
                    aria-label="Dismiss permission notice"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
            )}

            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}

export default MainLayout
