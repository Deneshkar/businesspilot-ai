
import { Settings, Building2, Bell, ShieldCheck, User } from 'lucide-react'

function SettingsPage() {
  const sections = [
    {
      title: 'Business Profile',
      description: 'Manage your business name and business information.',
      icon: Building2,
    },
    {
      title: 'Account Settings',
      description: 'Manage your personal account information.',
      icon: User,
    },
    {
      title: 'Notifications',
      description: 'Configure business and AI activity notifications.',
      icon: Bell,
    },
    {
      title: 'Security & Permissions',
      description: 'Manage access and business security settings.',
      icon: ShieldCheck,
    },
  ]

  return (
    <div className="space-y-7">
      <div>
        <h1 className="text-3xl font-bold text-white">Settings</h1>
        <p className="mt-2 text-sm text-slate-400">
          Configure your BusinessPilot AI workspace.
        </p>
      </div>

      <div className="rounded-lg border border-blue-500/20 bg-blue-500/5 p-4">
        <p className="text-sm text-blue-300">
          Settings will become configurable after authentication and backend integration.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {sections.map((section) => {
          const Icon = section.icon

          return (
            <div
              key={section.title}
              className="rounded-xl border border-slate-800 bg-slate-950 p-5"
            >
              <div className="mb-4 inline-flex rounded-lg bg-violet-500/10 p-3">
                <Icon size={22} className="text-violet-400" />
              </div>

              <h2 className="font-semibold text-white">{section.title}</h2>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                {section.description}
              </p>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default SettingsPage
