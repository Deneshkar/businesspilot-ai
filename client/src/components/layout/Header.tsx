
import { Menu, Bell, Search } from 'lucide-react'

interface HeaderProps {
  onMenuClick: () => void
}

function Header({ onMenuClick }: HeaderProps) {
  return (
    <header className="flex h-20 items-center justify-between border-b border-slate-800 bg-slate-950 px-4 sm:px-6 lg:px-8">
      <div className="flex items-center gap-4">
        <button
          onClick={onMenuClick}
          className="text-slate-400 hover:text-white lg:hidden"
          aria-label="Open navigation"
        >
          <Menu size={24} />
        </button>

        <div>
          <h2 className="text-lg font-semibold text-white">
            Business Workspace
          </h2>
          <p className="hidden text-xs text-slate-400 sm:block">
            Manage your business operations
          </p>
        </div>
      </div>

      <div className="flex items-center gap-4">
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

        <div className="flex items-center gap-3 border-l border-slate-800 pl-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-600 font-semibold text-white">
            D
          </div>

          <div className="hidden sm:block">
            <p className="text-sm font-medium text-white">Administrator</p>
            <p className="text-xs text-slate-400">Business Owner</p>
          </div>
        </div>
      </div>
    </header>
  )
}

export default Header
