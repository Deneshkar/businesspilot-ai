import { Link } from 'react-router-dom'
import { ArrowRight, ShieldAlert } from 'lucide-react'

import {
  getHomePath,
  primaryNavigation,
  settingsNavigation,
} from '../config/navigation'
import { ROLE_LABELS } from '../config/permissions'
import { usePermissions } from '../context/PermissionContext'

function ForbiddenPage() {
  const { role, permissions, hasPermission } = usePermissions()

  const accessibleItems = [
    ...primaryNavigation,
    settingsNavigation,
  ].filter(
    (item) =>
      !item.permission || hasPermission(item.permission)
  )

  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="w-full max-w-xl rounded-2xl border border-slate-800 bg-slate-950 p-8 text-center shadow-2xl">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-500/10 text-red-400">
          <ShieldAlert size={32} />
        </div>

        <p className="mt-6 text-sm font-semibold uppercase tracking-wider text-red-400">
          Error 403
        </p>

        <h1 className="mt-2 text-2xl font-bold text-white">
          Access denied
        </h1>

        <p className="mt-3 text-sm text-slate-400">
          Your role{role ? ` (${ROLE_LABELS[role]})` : ''} does not have
          permission to open this page. Ask a business owner if you need
          access.
        </p>

        <Link
          to={getHomePath(permissions)}
          className="mt-6 inline-flex items-center justify-center gap-2 rounded-lg bg-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-500"
        >
          Go to your workspace
          <ArrowRight size={17} />
        </Link>

        {accessibleItems.length > 0 && (
          <div className="mt-8 border-t border-slate-800 pt-6 text-left">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Available pages
            </p>

            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {accessibleItems.map((item) => (
                <Link
                  key={item.path}
                  to={item.path}
                  className="rounded-lg border border-slate-800 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-violet-500/60 hover:text-white"
                >
                  {item.name}
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default ForbiddenPage
