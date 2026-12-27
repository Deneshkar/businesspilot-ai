
import { useState } from 'react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts'
import {
  TrendingUp,
  ShoppingCart,
  DollarSign,
  Package,
  Download,
  CalendarDays,
} from 'lucide-react'

const salesData = [
  { month: 'Jan', revenue: 0 },
  { month: 'Feb', revenue: 0 },
  { month: 'Mar', revenue: 0 },
  { month: 'Apr', revenue: 0 },
  { month: 'May', revenue: 0 },
  { month: 'Jun', revenue: 0 },
]

const orderData = [
  { name: 'Pending', value: 0 },
  { name: 'Confirmed', value: 0 },
  { name: 'Completed', value: 0 },
  { name: 'Cancelled', value: 0 },
]

const COLORS = ['#f59e0b', '#3b82f6', '#10b981', '#ef4444']

function ReportsPage() {
  const [period, setPeriod] = useState('6-months')

  const stats = [
    {
      title: 'Total Revenue',
      value: '—',
      description: 'Awaiting sales data',
      icon: DollarSign,
      color: 'text-emerald-400',
      bg: 'bg-emerald-500/10',
    },
    {
      title: 'Total Orders',
      value: '—',
      description: 'Awaiting order data',
      icon: ShoppingCart,
      color: 'text-blue-400',
      bg: 'bg-blue-500/10',
    },
    {
      title: 'Average Order Value',
      value: '—',
      description: 'Awaiting transaction data',
      icon: TrendingUp,
      color: 'text-violet-400',
      bg: 'bg-violet-500/10',
    },
    {
      title: 'Products Sold',
      value: '—',
      description: 'Awaiting inventory data',
      icon: Package,
      color: 'text-amber-400',
      bg: 'bg-amber-500/10',
    },
  ]

  return (
    <div className="space-y-7">

      {/* Header */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            Reports & Analytics
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Understand your business performance through analytics.
          </p>
        </div>

        <button
          disabled
          title="Report export will be enabled after backend integration."
          className="flex cursor-not-allowed items-center justify-center gap-2 rounded-lg bg-violet-600/40 px-4 py-2.5 text-sm font-semibold text-white/60"
        >
          <Download size={17} />
          Export Report
        </button>
      </section>

      {/* Notice */}
      <div className="rounded-lg border border-blue-500/20 bg-blue-500/5 px-4 py-3">
        <p className="text-sm text-blue-300">
          Analytics are awaiting backend integration. Charts currently
          show empty demonstration data, not actual business performance.
        </p>
      </div>

      {/* Statistics */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon

          return (
            <div
              key={stat.title}
              className="rounded-xl border border-slate-800 bg-slate-950 p-5"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-400">{stat.title}</p>
                <div className={`rounded-lg p-2 ${stat.bg}`}>
                  <Icon size={20} className={stat.color} />
                </div>
              </div>

              <h2 className="mt-4 text-2xl font-bold text-white">
                {stat.value}
              </h2>

              <p className="mt-2 text-xs text-slate-500">
                {stat.description}
              </p>
            </div>
          )
        })}
      </section>

      {/* Sales Chart */}
      <section className="rounded-xl border border-slate-800 bg-slate-950 p-5">
        <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Revenue Overview
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Monthly sales revenue performance.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <CalendarDays size={17} className="text-slate-400" />
            <select
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-violet-500"
            >
              <option value="6-months">Last 6 months</option>
              <option value="12-months">Last 12 months</option>
            </select>
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={salesData}>
              <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
              <XAxis dataKey="month" stroke="#94a3b8" />
              <YAxis stroke="#94a3b8" />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: '8px',
                  color: '#fff',
                }}
              />
              <Bar
                dataKey="revenue"
                fill="#8b5cf6"
                radius={[5, 5, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <p className="mt-3 text-center text-xs text-slate-500">
          No revenue records available yet.
        </p>
      </section>

      {/* Order Analytics and Inventory */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">

        <div className="rounded-xl border border-slate-800 bg-slate-950 p-5">
          <h2 className="text-lg font-semibold text-white">
            Order Distribution
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Breakdown of order statuses.
          </p>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={orderData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={85}
                  label
                >
                  {orderData.map((entry, index) => (
                    <Cell key={entry.name} fill={COLORS[index]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <p className="text-center text-xs text-slate-500">
            No order records available yet.
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">
              Inventory Insights
            </h2>
            <Package size={20} className="text-violet-400" />
          </div>

          <div className="mt-6 flex min-h-52 flex-col items-center justify-center text-center">
            <Package size={34} className="text-slate-500" />

            <p className="mt-4 font-medium text-white">
              Inventory analytics unavailable
            </p>

            <p className="mt-2 max-w-xs text-sm text-slate-500">
              Stock distribution, low-stock trends and product
              performance will appear when inventory data is connected.
            </p>
          </div>
        </div>

      </section>
    </div>
  )
}

export default ReportsPage
