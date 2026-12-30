
import { useCallback, useEffect, useState } from 'react'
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
  AlertTriangle,
  RefreshCw,
} from 'lucide-react'

import { getApiErrorMessage } from '../services/api'
import {
  getAnalyticsReport,
  type AnalyticsReport,
} from '../services/reportService'

const COLORS = ['#f59e0b', '#3b82f6', '#10b981', '#ef4444']

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('en-LK', {
    style: 'currency',
    currency: 'LKR',
    maximumFractionDigits: 2,
  }).format(amount)

function ReportsPage() {
  const [period, setPeriod] = useState<'6-months' | '12-months'>('6-months')
  const [report, setReport] = useState<AnalyticsReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadReport = useCallback(async () => {
    try {
      setLoading(true)
      setError('')

      const data = await getAnalyticsReport(period)
      setReport(data)
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(err, 'Unable to load analytics. Please try again.')
      )
    } finally {
      setLoading(false)
    }
  }, [period])

  useEffect(() => {
    void loadReport()
  }, [loadReport])

  const stats = [
    {
      title: 'Total Revenue',
      value: formatCurrency(report?.summary.totalRevenue ?? 0),
      description: 'Revenue from paid orders',
      icon: DollarSign,
      color: 'text-emerald-400',
      bg: 'bg-emerald-500/10',
    },
    {
      title: 'Total Orders',
      value: String(report?.summary.totalOrders ?? 0),
      description: 'All recorded orders',
      icon: ShoppingCart,
      color: 'text-blue-400',
      bg: 'bg-blue-500/10',
    },
    {
      title: 'Average Order Value',
      value: formatCurrency(report?.summary.averageOrderValue ?? 0),
      description: 'Average of paid orders',
      icon: TrendingUp,
      color: 'text-violet-400',
      bg: 'bg-violet-500/10',
    },
    {
      title: 'Products Sold',
      value: String(report?.summary.productsSold ?? 0),
      description: 'Units from paid orders',
      icon: Package,
      color: 'text-amber-400',
      bg: 'bg-amber-500/10',
    },
  ]

  const handleExport = () => {
    if (!report) return

    const rows = [
      ['Metric', 'Value'],
      ['Total Revenue (LKR)', report.summary.totalRevenue],
      ['Total Orders', report.summary.totalOrders],
      ['Average Order Value (LKR)', report.summary.averageOrderValue],
      ['Paid Orders', report.summary.paidOrderCount],
      ['Products Sold', report.summary.productsSold],
      [],
      ['Month', 'Revenue (LKR)'],
      ...report.monthlyRevenue.map((item) => [item.month, item.revenue]),
      [],
      ['Order Status', 'Count'],
      ...report.orderDistribution.map((item) => [item.name, item.value]),
      [],
      ['Inventory Metric', 'Value'],
      ['Active Products', report.inventory.totalProducts],
      ['Units in Stock', report.inventory.totalUnitsInStock],
      ['Low Stock Products', report.inventory.lowStockCount],
      ['Out of Stock Products', report.inventory.outOfStockCount],
    ]

    const csv = rows
      .map((row) =>
        row.map((value) => {
          const text = String(value ?? '')
          return `"${text.replace(/"/g, '""')}"`
        }).join(',')
      )
      .join('\n')

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')

    link.href = url
    link.download = `shalora-report-${period}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-7">

      {/* Header */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            Reports & Analytics
          </h1>

          <p className="mt-2 text-sm text-slate-400">
            Understand your business performance through real analytics.
          </p>
        </div>

        <button
          onClick={handleExport}
          disabled={!report || loading || !!error}
          className="flex items-center justify-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Download size={17} />
          Export CSV Report
        </button>
      </section>

      {/* Loading */}
      {loading && (
        <div className="rounded-xl border border-slate-800 bg-slate-950 p-8 text-center">
          <RefreshCw size={25} className="mx-auto animate-spin text-violet-400" />
          <p className="mt-3 text-sm text-slate-400">
            Loading business analytics...
          </p>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-5">
          <p className="text-sm text-red-400">{error}</p>

          <button
            onClick={() => void loadReport()}
            className="mt-3 text-sm font-medium text-violet-400 hover:text-violet-300"
          >
            Try again
          </button>
        </div>
      )}

      {/* Report Content */}
      {!loading && !error && report && (
        <>
          {/* Statistics */}
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">
                Business Performance
              </h2>

              <span className="text-xs text-emerald-400">
                Live business data
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {stats.map((stat) => {
                const Icon = stat.icon

                return (
                  <div
                    key={stat.title}
                    className="rounded-xl border border-slate-800 bg-slate-950 p-5"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-sm text-slate-400">
                        {stat.title}
                      </p>

                      <div className={`rounded-lg p-2 ${stat.bg}`}>
                        <Icon size={20} className={stat.color} />
                      </div>
                    </div>

                    <h2 className="mt-4 break-words text-2xl font-bold text-white">
                      {stat.value}
                    </h2>

                    <p className="mt-2 text-xs text-slate-500">
                      {stat.description}
                    </p>
                  </div>
                )
              })}
            </div>
          </section>

          {/* Revenue Chart */}
          <section className="rounded-xl border border-slate-800 bg-slate-950 p-5">
            <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-lg font-semibold text-white">
                  Revenue Overview
                </h2>

                <p className="mt-1 text-sm text-slate-400">
                  Monthly revenue from paid orders.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <CalendarDays size={17} className="text-slate-400" />

                <select
                  value={period}
                  onChange={(event) =>
                    setPeriod(event.target.value as '6-months' | '12-months')
                  }
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-violet-500"
                >
                  <option value="6-months">Last 6 months</option>
                  <option value="12-months">Last 12 months</option>
                </select>
              </div>
            </div>

            <div className="h-72 w-full">
              {report.monthlyRevenue.some((item) => item.revenue > 0) ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.monthlyRevenue}>
                    <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
                    <XAxis dataKey="month" stroke="#94a3b8" />
                    <YAxis
                      stroke="#94a3b8"
                      tickFormatter={(value) => `Rs. ${value}`}
                    />

                    <Tooltip
                      formatter={(value) => formatCurrency(Number(value))}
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
              ) : (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <TrendingUp size={32} className="text-slate-500" />

                  <p className="mt-3 text-sm font-medium text-white">
                    No paid sales recorded
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    Revenue data will appear when paid orders are recorded.
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* Order Analytics and Inventory */}
          <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">

            {/* Order Distribution */}
            <div className="rounded-xl border border-slate-800 bg-slate-950 p-5">
              <h2 className="text-lg font-semibold text-white">
                Order Distribution
              </h2>

              <p className="mt-1 text-sm text-slate-400">
                Breakdown of all order statuses.
              </p>

              <div className="h-64">
                {report.summary.totalOrders > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={report.orderDistribution}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={85}
                        label
                      >
                        {report.orderDistribution.map((entry, index) => (
                          <Cell
                            key={entry.name}
                            fill={COLORS[index % COLORS.length]}
                          />
                        ))}
                      </Pie>

                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          border: '1px solid #334155',
                          borderRadius: '8px',
                          color: '#fff',
                        }}
                      />

                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full flex-col items-center justify-center text-center">
                    <ShoppingCart size={30} className="text-slate-500" />

                    <p className="mt-3 text-sm text-slate-400">
                      No orders available yet.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Inventory Insights */}
            <div className="rounded-xl border border-slate-800 bg-slate-950 p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-white">
                  Inventory Insights
                </h2>

                <Package size={20} className="text-violet-400" />
              </div>

              <div className="mt-6 space-y-5">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-slate-400">
                    Active products
                  </span>

                  <span className="font-semibold text-white">
                    {report.inventory.totalProducts}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-sm text-slate-400">
                    Total units in stock
                  </span>

                  <span className="font-semibold text-white">
                    {report.inventory.totalUnitsInStock}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm text-slate-400">
                    <AlertTriangle size={15} className="text-amber-400" />
                    Low-stock products
                  </span>

                  <span className="font-semibold text-amber-400">
                    {report.inventory.lowStockCount}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm text-slate-400">
                    <Package size={15} className="text-red-400" />
                    Out-of-stock products
                  </span>

                  <span className="font-semibold text-red-400">
                    {report.inventory.outOfStockCount}
                  </span>
                </div>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  )
}

export default ReportsPage
