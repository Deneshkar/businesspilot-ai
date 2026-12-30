
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Menu,
  Bell,
  Search,
  ChevronDown,
  UserRound,
  Settings,
  LogOut,
  RefreshCw,
} from 'lucide-react'

import { PERMISSIONS, ROLE_LABELS } from '../../config/permissions'
import { useAuth } from '../../context/AuthContext'
import { usePermissions } from '../../context/PermissionContext'

interface HeaderProps {
  onMenuClick: () => void
}

function Header({ onMenuClick }: HeaderProps) {
  const { user, logout } = useAuth()
  const {
    role,
    refreshing,
    hasPermission,
    refreshPermissions,
  } = usePermissions()
  const navigate = useNavigate()

  const [profileOpen, setProfileOpen] = useState(false)

  const roleLabel = role ? ROLE_LABELS[role] : 'Business Member'
  const canViewSettings = hasPermission(PERMISSIONS.SETTINGS_VIEW)

  const handleLogout = () => {
    logout()
    setProfileOpen(false)
    navigate('/login', { replace: true })
  }

  const userInitial = user?.name?.charAt(0).toUpperCase() || 'U'

  return (
    <header className="flex h-20 items-center justify-between border-b border-slate-800 bg-slate-950 px-4 sm:px-6 lg:px-8">

      {/* Left Section */}
      <div className="flex items-center gap-4">
        <button
          onClick={onMenuClick}
          className="text-slate-400 hover:text-white lg:hidden"
          aria-label="Open navigation"
        >
          <Menu size={24} />
        </button>

        <img
          src="/image/Shalora%20AI%20Gradient%20Ribbon%20Logo.png"
          alt="Shalora AI — Business Operations Platform"
          className="h-auto w-28 sm:w-36"
        />

        <div className="hidden xl:block">
          <h2 className="text-lg font-semibold text-white">
            Business Workspace
          </h2>
          <p className="text-xs text-slate-400">
            Manage your business operations
          </p>
        </div>
      </div>

      {/* Right Section */}
      <div className="flex items-center gap-3 sm:gap-4">

        <button
          className="hidden rounded-lg border border-slate-700 p-2 text-slate-400 hover:bg-slate-800 sm:block"
          aria-label="Search"
        >
          <Search size={19} />
        </button>

        <button
          className="relative rounded-lg p-2 text-slate-400 hover:bg-slate-800"
          aria-label="Notifications"
        >
          <Bell size={20} />
          <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-violet-500" />
        </button>

        {/* Profile Dropdown */}
        <div className="relative border-l border-slate-800 pl-3 sm:pl-4">

          <button
            onClick={() => setProfileOpen((previous) => !previous)}
            className="flex items-center gap-2 rounded-lg p-1.5 transition hover:bg-slate-800 sm:gap-3"
            aria-label="Open profile menu"
            aria-expanded={profileOpen}
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-600 font-semibold text-white">
              {userInitial}
            </div>

            <div className="hidden text-left sm:block">
              <p className="text-sm font-medium text-white">
                {user?.name || 'Administrator'}
              </p>
              <p className="text-xs text-slate-400">
                {roleLabel}
              </p>
            </div>

            <ChevronDown
              size={16}
              className={`hidden text-slate-400 transition sm:block ${
                profileOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {/* Dropdown Menu */}
          {profileOpen && (
            <div className="absolute right-0 top-full z-50 mt-3 w-60 overflow-hidden rounded-xl border border-slate-800 bg-slate-900 shadow-2xl">

              <div className="border-b border-slate-800 px-4 py-3">
                <p className="text-sm font-semibold text-white">
                  {user?.name || 'Administrator'}
                </p>

                <p className="mt-1 truncate text-xs text-slate-400">
                  {user?.email || 'Business account'}
                </p>
              </div>

              <div className="p-2">

                <button
                  onClick={() => setProfileOpen(false)}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-300 transition hover:bg-slate-800 hover:text-white"
                >
                  <UserRound size={17} />
                  My Profile
                </button>

                {canViewSettings && (
                  <button
                    onClick={() => {
                      setProfileOpen(false)
                      navigate('/settings')
                    }}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-300 transition hover:bg-slate-800 hover:text-white"
                  >
                    <Settings size={17} />
                    Settings
                  </button>
                )}

                <button
                  onClick={() => {
                    setProfileOpen(false)
                    void refreshPermissions()
                  }}
                  disabled={refreshing}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <RefreshCw
                    size={17}
                    className={refreshing ? 'animate-spin' : ''}
                  />
                  {refreshing ? 'Refreshing...' : 'Refresh permissions'}
                </button>

                <div className="my-2 border-t border-slate-800" />

                <button
                  onClick={handleLogout}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-red-400 transition hover:bg-red-500/10"
                >
                  <LogOut size={17} />
                  Log out
                </button>

              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}

export default Header
