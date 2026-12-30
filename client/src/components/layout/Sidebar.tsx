import { NavLink } from 'react-router-dom'
import { X, Zap } from 'lucide-react'

import {
  primaryNavigation,
  settingsNavigation,
} from '../../config/navigation'
import { usePermissions } from '../../context/PermissionContext'

interface SidebarProps {
  isOpen: boolean
  onClose: () => void
}

function Sidebar({ isOpen, onClose }: SidebarProps) {
  const { hasPermission } = usePermissions()

  const navigation = primaryNavigation.filter(
    (item) =>
      !item.permission || hasPermission(item.permission)
  )

  const canViewSettings =
    !settingsNavigation.permission ||
    hasPermission(settingsNavigation.permission)

  const SettingsIcon = settingsNavigation.icon

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-800 bg-slate-950 transition-transform duration-300 lg:static lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-20 items-center justify-between border-b border-slate-800 px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-600">
              <Zap className="h-6 w-6 text-white" />
            </div>

            <div>
              <h1 className="text-lg font-bold text-white">
                Shalora AI
              </h1>
              <p className="text-xs text-slate-400">AI Operations</p>
            </div>
          </div>

          <button onClick={onClose} className="text-slate-400 lg:hidden">
            <X size={22} />
          </button>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto px-4 py-6">
          <p className="mb-4 px-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Workspace
          </p>

          {navigation.map((item) => {
            const Icon = item.icon

            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                onClick={onClose}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition ${
                    isActive
                      ? 'bg-violet-600 text-white'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                  }`
                }
              >
                <Icon size={19} />
                {item.name}
              </NavLink>
            )
          })}
        </div>

        <div className="border-t border-slate-800 p-4">
          {canViewSettings && (
            <NavLink
              to={settingsNavigation.path}
              onClick={onClose}
              className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <SettingsIcon size={19} />
              {settingsNavigation.name}
            </NavLink>
          )}

          <div className="mt-4 rounded-xl bg-slate-900 p-3">
            <p className="text-sm font-semibold text-white">
              Shalora AI
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Your business, smarter.
            </p>
          </div>
        </div>
      </aside>
    </>
  )
}

export default Sidebar
