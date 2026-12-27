
import {
  DollarSign,
  ShoppingCart,
  Package,
  AlertTriangle,
  ArrowUpRight,
  Bot,
  Clock,
  Activity,
  Plus,
  ArrowRight,
} from 'lucide-react'

const stats = [
  {
    title: 'Total Revenue',
    value: '—',
    description: 'Waiting for sales data',
    icon: DollarSign,
    color: 'text-emerald-400',
    bg: 'bg-emerald-500/10',
  },
  {
    title: 'Total Orders',
    value: '—',
    description: 'Waiting for order data',
    icon: ShoppingCart,
    color: 'text-blue-400',
    bg: 'bg-blue-500/10',
  },
  {
    title: 'Products',
    value: '—',
    description: 'Waiting for inventory data',
    icon: Package,
    color: 'text-violet-400',
    bg: 'bg-violet-500/10',
  },
  {
    title: 'Low Stock Items',
    value: '—',
    description: 'Inventory monitoring',
    icon: AlertTriangle,
    color: 'text-amber-400',
    bg: 'bg-amber-500/10',
  },
]

function DashboardPage() {
  return (
    <div className="space-y-8">

      {/* Welcome Section */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            Dashboard Overview
          </h1>

          <p className="mt-2 text-sm text-slate-400">
            Here's what's happening with your business today.
          </p>
        </div>

        <button className="flex items-center justify-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-700">
          <Plus size={18} />
          Add New Product
        </button>
      </section>

      {/* Statistics */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">
            Business Statistics
          </h2>

          <span className="text-xs text-slate-500">
            Live data not connected
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((stat) => {
            const Icon = stat.icon

            return (
              <div
                key={stat.title}
                className="rounded-xl border border-slate-800 bg-slate-950 p-5 transition hover:border-slate-700"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm text-slate-400">
                    {stat.title}
                  </p>

                  <div className={`rounded-lg p-2 ${stat.bg}`}>
                    <Icon size={20} className={stat.color} />
                  </div>
                </div>

                <h3 className="mt-4 text-3xl font-bold text-white">
                  {stat.value}
                </h3>

                <div className="mt-2 flex items-center gap-2">
                  <span className="text-xs text-slate-500">
                    {stat.description}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Sales and AI Activity */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">

        {/* Sales Overview */}
        <div className="rounded-xl border border-slate-800 bg-slate-950 p-5 xl:col-span-2">

          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-white">
                Sales Overview
              </h2>

              <p className="mt-1 text-sm text-slate-400">
                Monitor your business sales performance.
              </p>
            </div>

            <div className="rounded-lg bg-blue-500/10 p-2">
              <Activity size={20} className="text-blue-400" />
            </div>
          </div>

          <div className="flex min-h-64 flex-col items-center justify-center text-center">

            <div className="rounded-full bg-slate-900 p-4">
              <Activity size={32} className="text-slate-500" />
            </div>

            <h3 className="mt-4 font-medium text-white">
              No sales data available
            </h3>

            <p className="mt-2 max-w-sm text-sm text-slate-500">
              Sales performance charts will appear here once your
              business transactions are connected.
            </p>

          </div>
        </div>

        {/* AI Activity */}
        <div className="rounded-xl border border-slate-800 bg-slate-950 p-5">

          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-violet-500/10 p-2">
              <Bot size={22} className="text-violet-400" />
            </div>

            <div>
              <h2 className="font-semibold text-white">
                AI Activity
              </h2>

              <p className="text-xs text-slate-400">
                Your business assistant
              </p>
            </div>
          </div>

          <div className="mt-6 rounded-lg border border-dashed border-slate-700 p-6 text-center">

            <Clock size={28} className="mx-auto text-slate-500" />

            <p className="mt-3 text-sm font-medium text-white">
              No recent AI activity
            </p>

            <p className="mt-2 text-xs text-slate-500">
              Your AI operations and completed tasks will appear here.
            </p>

          </div>

          <a
            href="/assistant"
            className="mt-5 flex items-center justify-center gap-2 text-sm font-medium text-violet-400 hover:text-violet-300"
          >
            Open AI Assistant
            <ArrowRight size={16} />
          </a>

        </div>
      </section>

      {/* Orders and Inventory */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">

        {/* Recent Orders */}
        <div className="rounded-xl border border-slate-800 bg-slate-950 p-5">

          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">
              Recent Orders
            </h2>

            <ShoppingCart size={20} className="text-slate-400" />
          </div>

          <div className="flex min-h-40 flex-col items-center justify-center text-center">
            <ShoppingCart size={28} className="text-slate-500" />

            <p className="mt-3 text-sm font-medium text-white">
              No orders yet
            </p>

            <p className="mt-1 text-xs text-slate-500">
              Your recent customer orders will appear here.
            </p>
          </div>

          <a
            href="/orders"
            className="flex items-center justify-center gap-2 border-t border-slate-800 pt-4 text-sm text-violet-400 hover:text-violet-300"
          >
            View all orders
            <ArrowUpRight size={16} />
          </a>

        </div>

        {/* Inventory Alerts */}
        <div className="rounded-xl border border-slate-800 bg-slate-950 p-5">

          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">
              Inventory Alerts
            </h2>

            <AlertTriangle size={20} className="text-amber-400" />
          </div>

          <div className="flex min-h-40 flex-col items-center justify-center text-center">
            <Package size={28} className="text-slate-500" />

            <p className="mt-3 text-sm font-medium text-white">
              Inventory data unavailable
            </p>

            <p className="mt-1 text-xs text-slate-500">
              Stock warnings will appear when products are added.
            </p>
          </div>

          <a
            href="/inventory"
            className="flex items-center justify-center gap-2 border-t border-slate-800 pt-4 text-sm text-violet-400 hover:text-violet-300"
          >
            Manage inventory
            <ArrowUpRight size={16} />
          </a>

        </div>

      </section>

    </div>
  )
}

export default DashboardPage
