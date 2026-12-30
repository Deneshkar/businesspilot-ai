
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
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
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock3,
} from 'lucide-react'

import { PERMISSIONS } from '../config/permissions'
import PermissionGuard from '../components/PermissionGuard'
import { getApiErrorMessage } from '../services/api'
import {
  getDashboardData,
  type DashboardData,
} from '../services/dashboardService'
import {
  getRecentAIActivities,
  type AIActivity,
} from '../services/aiActivityService'

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('en-LK', {
    style: 'currency',
    currency: 'LKR',
    maximumFractionDigits: 2,
  }).format(amount)

const formatDate = (date: string) =>
  new Date(date).toLocaleDateString('en-LK', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

const statusStyles: Record<string, string> = {
  pending: 'bg-amber-500/10 text-amber-400',
  confirmed: 'bg-blue-500/10 text-blue-400',
  completed: 'bg-emerald-500/10 text-emerald-400',
  cancelled: 'bg-red-500/10 text-red-400',
}

const activityStatusStyles = {
  success: 'bg-emerald-500/10 text-emerald-400',
  failed: 'bg-red-500/10 text-red-400',
  pending: 'bg-amber-500/10 text-amber-400',
}

function DashboardPage() {
  const [dashboard, setDashboard] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activities, setActivities] = useState<AIActivity[]>([])
  const [activityLoading, setActivityLoading] = useState(true)
  const [activityError, setActivityError] = useState('')

  const loadDashboard = useCallback(async () => {
    try {
      setLoading(true)
      setError('')

      const data = await getDashboardData()
      setDashboard(data)
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(err, 'Unable to load dashboard data. Please try again.')
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  const loadActivities = useCallback(async () => {
    try {
      setActivityLoading(true)
      setActivityError('')

      const data = await getRecentAIActivities(5)
      setActivities(data)
    } catch (error: unknown) {
      setActivityError(
        getApiErrorMessage(error, 'Unable to load AI activity.')
      )
    } finally {
      setActivityLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadActivities()
  }, [loadActivities])

  const summary = dashboard?.summary

  const stats = [
    {
      title: 'Total Revenue',
      value: formatCurrency(summary?.totalRevenue ?? 0),
      description: 'Revenue from paid orders',
      icon: DollarSign,
      color: 'text-emerald-400',
      bg: 'bg-emerald-500/10',
    },
    {
      title: 'Total Orders',
      value: String(summary?.totalOrders ?? 0),
      description: 'All recorded orders',
      icon: ShoppingCart,
      color: 'text-blue-400',
      bg: 'bg-blue-500/10',
    },
    {
      title: 'Products',
      value: String(summary?.totalProducts ?? 0),
      description: 'Active inventory products',
      icon: Package,
      color: 'text-violet-400',
      bg: 'bg-violet-500/10',
    },
    {
      title: 'Low Stock Items',
      value: String(summary?.lowStockCount ?? 0),
      description: 'Products requiring attention',
      icon: AlertTriangle,
      color: 'text-amber-400',
      bg: 'bg-amber-500/10',
    },
  ]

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

        <PermissionGuard
          allPermissions={[
            PERMISSIONS.INVENTORY_VIEW,
            PERMISSIONS.INVENTORY_CREATE,
          ]}
        >
          <Link
            to="/inventory"
            className="flex items-center justify-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-700"
          >
            <Plus size={18} />
            Add New Product
          </Link>
        </PermissionGuard>
      </section>

      {/* Loading and Error */}
      {loading && (
        <div className="rounded-xl border border-slate-800 bg-slate-950 p-8 text-center">
          <RefreshCw className="mx-auto animate-spin text-violet-400" size={25} />
          <p className="mt-3 text-sm text-slate-400">
            Loading your business data...
          </p>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-5">
          <p className="text-sm text-red-400">{error}</p>
          <button
            onClick={() => void loadDashboard()}
            className="mt-3 text-sm font-medium text-violet-400 hover:text-violet-300"
          >
            Try again
          </button>
        </div>
      )}

      {!loading && !error && dashboard && (
        <>
          {/* Statistics */}
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">
                Business Statistics
              </h2>

              <span className="text-xs text-emerald-400">
                Connected to live business data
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

                    <h3 className="mt-4 break-words text-2xl font-bold text-white">
                      {stat.value}
                    </h3>

                    <p className="mt-2 text-xs text-slate-500">
                      {stat.description}
                    </p>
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
                    Your recorded paid-order revenue.
                  </p>
                </div>

                <div className="rounded-lg bg-blue-500/10 p-2">
                  <Activity size={20} className="text-blue-400" />
                </div>
              </div>

              <div className="mt-6 rounded-lg bg-slate-900/60 p-6">
                <p className="text-sm text-slate-400">
                  Total recorded revenue
                </p>

                <h3 className="mt-2 text-3xl font-bold text-white">
                  {formatCurrency(summary?.totalRevenue ?? 0)}
                </h3>

                <p className="mt-2 text-xs text-slate-500">
                  Calculated from paid orders that are not cancelled.
                </p>

                <div className="mt-5 border-t border-slate-800 pt-4">
                  <p className="text-sm text-slate-400">
                    Total orders: {summary?.totalOrders ?? 0}
                  </p>
                </div>
              </div>
            </div>

            {/* AI Activity */}
            <div className="rounded-xl border border-slate-800 bg-slate-950 p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-violet-500/10 p-2">
                    <Bot size={22} className="text-violet-400" />
                  </div>

                  <div>
                    <h2 className="font-semibold text-white">AI Activity</h2>
                    <p className="text-xs text-slate-400">
                      Your business assistant
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => void loadActivities()}
                  disabled={activityLoading}
                  title="Refresh AI activity"
                  className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white disabled:opacity-50"
                >
                  <RefreshCw
                    size={16}
                    className={activityLoading ? 'animate-spin' : ''}
                  />
                </button>
              </div>

              <div className="mt-5 space-y-4">
                {activityLoading ? (
                  <div className="py-8 text-center text-sm text-slate-400">
                    <RefreshCw size={22} className="mx-auto animate-spin text-violet-400" />
                    <p className="mt-3">Loading AI activity...</p>
                  </div>
                ) : activityError ? (
                  <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-4 text-center">
                    <p className="text-sm text-red-400">{activityError}</p>
                    <button
                      onClick={() => void loadActivities()}
                      className="mt-2 text-xs text-violet-400 hover:text-violet-300"
                    >
                      Try again
                    </button>
                  </div>
                ) : activities.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-700 p-6 text-center">
                    <Clock size={28} className="mx-auto text-slate-500" />
                    <p className="mt-3 text-sm font-medium text-white">
                      No AI activity yet
                    </p>
                    <p className="mt-2 text-xs text-slate-500">
                      Ask Shalora AI to perform a business operation to see activity here.
                    </p>
                  </div>
                ) : (
                  activities.map((activity) => {
                    const StatusIcon =
                      activity.status === 'success'
                        ? CheckCircle2
                        : activity.status === 'failed'
                          ? XCircle
                          : Clock3

                    return (
                      <div
                        key={activity._id}
                        className="flex items-start gap-3 border-b border-slate-800 pb-4 last:border-0 last:pb-0"
                      >
                        <div className="mt-1 shrink-0">
                          <StatusIcon
                            size={18}
                            className={
                              activity.status === 'success'
                                ? 'text-emerald-400'
                                : activity.status === 'failed'
                                  ? 'text-red-400'
                                  : 'text-amber-400'
                            }
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="break-words text-sm font-medium text-white">
                            {activity.action.replace(/_/g, ' ')}
                          </p>

                          <p className="mt-1 break-words text-xs leading-5 text-slate-400">
                            {activity.description}
                          </p>

                          <p className="mt-2 text-xs text-slate-500">
                            {new Date(activity.createdAt).toLocaleString('en-LK')}
                          </p>
                        </div>

                        <span
                          className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-medium capitalize ${
                            activityStatusStyles[activity.status]
                          }`}
                        >
                          {activity.status}
                        </span>
                      </div>
                    )
                  })
                )}
              </div>

              <Link
                to="/assistant"
                className="mt-5 flex items-center justify-center gap-2 border-t border-slate-800 pt-4 text-sm font-medium text-violet-400 hover:text-violet-300"
              >
                Open AI Assistant
                <ArrowRight size={16} />
              </Link>
            </div>
          </section>

          {/* Recent Orders and Inventory Alerts */}
          <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">

            {/* Recent Orders */}
            <div className="rounded-xl border border-slate-800 bg-slate-950 p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-white">
                  Recent Orders
                </h2>

                <ShoppingCart size={20} className="text-slate-400" />
              </div>

              {dashboard.recentOrders.length === 0 ? (
                <div className="flex min-h-40 flex-col items-center justify-center text-center">
                  <ShoppingCart size={28} className="text-slate-500" />

                  <p className="mt-3 text-sm font-medium text-white">
                    No orders yet
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    Your recent customer orders will appear here.
                  </p>
                </div>
              ) : (
                <div className="mt-5 space-y-4">
                  {dashboard.recentOrders.map((order) => (
                    <div
                      key={order._id}
                      className="flex flex-col gap-2 border-b border-slate-800 pb-4 last:border-0"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-white">
                            {order.orderNumber}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {order.customerId?.name ?? 'Unknown customer'}
                          </p>
                        </div>

                        <span
                          className={`rounded-full px-2.5 py-1 text-xs capitalize ${
                            statusStyles[order.status] ??
                            'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {order.status}
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-xs text-slate-500">
                          {formatDate(order.createdAt)}
                        </span>

                        <span className="text-sm font-semibold text-white">
                          {formatCurrency(order.totalAmount)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <PermissionGuard permission={PERMISSIONS.ORDERS_VIEW}>
                <Link
                  to="/orders"
                  className="mt-4 flex items-center justify-center gap-2 border-t border-slate-800 pt-4 text-sm text-violet-400 hover:text-violet-300"
                >
                  View all orders
                  <ArrowUpRight size={16} />
                </Link>
              </PermissionGuard>
            </div>

            {/* Inventory Alerts */}
            <div className="rounded-xl border border-slate-800 bg-slate-950 p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-white">
                  Inventory Alerts
                </h2>

                <AlertTriangle size={20} className="text-amber-400" />
              </div>

              {dashboard.lowStockProducts.length === 0 ? (
                <div className="flex min-h-40 flex-col items-center justify-center text-center">
                  <Package size={28} className="text-emerald-400" />

                  <p className="mt-3 text-sm font-medium text-white">
                    No low-stock products
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    Your active products are above their stock thresholds.
                  </p>
                </div>
              ) : (
                <div className="mt-5 space-y-4">
                  {dashboard.lowStockProducts.slice(0, 5).map((product) => (
                    <div
                      key={product._id}
                      className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3 last:border-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">
                          {product.name}
                        </p>

                        <p className="mt-1 text-xs text-slate-500">
                          SKU: {product.sku}
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold text-amber-400">
                          {product.quantity} left
                        </p>

                        <p className="text-xs text-slate-500">
                          Threshold: {product.lowStockThreshold}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <PermissionGuard permission={PERMISSIONS.INVENTORY_VIEW}>
                <Link
                  to="/inventory"
                  className="mt-4 flex items-center justify-center gap-2 border-t border-slate-800 pt-4 text-sm text-violet-400 hover:text-violet-300"
                >
                  Manage inventory
                  <ArrowUpRight size={16} />
                </Link>
              </PermissionGuard>
            </div>
          </section>
        </>
      )}
    </div>
  )
}

export default DashboardPage
