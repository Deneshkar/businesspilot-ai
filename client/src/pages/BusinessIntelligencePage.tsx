import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  BarChart3,
  Boxes,
  Check,
  CircleCheck,
  RefreshCw,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import PermissionGuard from '../components/PermissionGuard'
import { PERMISSIONS } from '../config/permissions'
import { usePermissions } from '../context/PermissionContext'
import { getApiErrorMessage } from '../services/api'
import {
  generateIntelligence,
  getAnomalies,
  getCustomerInsights,
  getInventoryInsights,
  getMonthlyForecast,
  getRecommendations,
  getSalesAnalytics,
  reviewRecommendation,
  updateAnomalyStatus,
  type BusinessAnomaly,
  type BusinessRecommendation,
  type CustomerInsights,
  type InventoryInsights,
  type MonthlyForecast,
  type SalesAnalytics,
} from '../services/intelligenceService'

type IntelligenceTab =
  | 'sales'
  | 'forecast'
  | 'customers'
  | 'inventory'
  | 'recommendations'
  | 'alerts'

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('en-LK', {
    style: 'currency',
    currency: 'LKR',
    maximumFractionDigits: 0,
  }).format(value)

const formatChange = (value: number | null) =>
  value === null ? 'No comparison' : `${value > 0 ? '+' : ''}${value}%`

const cardClass = 'rounded-xl border border-slate-800 bg-slate-950 p-5'

const MetricCard = ({
  label,
  value,
  detail,
  icon: Icon,
  color,
}: {
  label: string
  value: string
  detail: string
  icon: typeof TrendingUp
  color: string
}) => (
  <div className={cardClass}>
    <div className="flex items-start justify-between gap-3">
      <div>
        <p className="text-sm text-slate-400">{label}</p>
        <p className="mt-2 text-2xl font-bold text-white">{value}</p>
        <p className="mt-1 text-xs text-slate-500">{detail}</p>
      </div>
      <Icon className={color} size={22} />
    </div>
  </div>
)

const EvidenceList = ({
  evidence,
}: {
  evidence: Array<{ label: string; value: string; detail?: string }>
}) =>
  evidence.length > 0 ? (
    <dl className="mt-4 grid gap-2 sm:grid-cols-2">
      {evidence.map((item) => (
        <div key={`${item.label}-${item.value}`} className="rounded-lg bg-slate-900 px-3 py-2">
          <dt className="text-xs text-slate-500">{item.label}</dt>
          <dd className="mt-1 text-sm font-medium text-slate-200">{item.value}</dd>
          {item.detail && <p className="mt-1 text-xs text-slate-500">{item.detail}</p>}
        </div>
      ))}
    </dl>
  ) : null

const evidenceValue = (value: unknown) =>
  typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
    ? String(value)
    : JSON.stringify(value)

export default function BusinessIntelligencePage() {
  const { hasPermission } = usePermissions()
  const [period, setPeriod] = useState('30d')
  const [tab, setTab] = useState<IntelligenceTab>('sales')
  const [inventoryPage, setInventoryPage] = useState(1)
  const [sales, setSales] = useState<SalesAnalytics | null>(null)
  const [forecast, setForecast] = useState<MonthlyForecast | null>(null)
  const [customers, setCustomers] = useState<CustomerInsights | null>(null)
  const [inventory, setInventory] = useState<InventoryInsights | null>(null)
  const [recommendations, setRecommendations] = useState<BusinessRecommendation[]>([])
  const [anomalies, setAnomalies] = useState<BusinessAnomaly[]>([])
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [pendingAction, setPendingAction] = useState('')
  const [error, setError] = useState('')

  const tabs = useMemo(() => [
    { id: 'sales' as const, label: 'Sales analytics', icon: BarChart3 },
    { id: 'forecast' as const, label: 'Demand forecasting', icon: TrendingUp, permission: PERMISSIONS.FORECAST_VIEW },
    { id: 'customers' as const, label: 'Customer insights', icon: Users, permission: PERMISSIONS.CUSTOMER_INSIGHTS_VIEW },
    { id: 'inventory' as const, label: 'Inventory intelligence', icon: Boxes },
    { id: 'recommendations' as const, label: 'AI recommendations', icon: Sparkles, permission: PERMISSIONS.RECOMMENDATIONS_VIEW },
    { id: 'alerts' as const, label: 'Predictive alerts', icon: AlertTriangle, permission: PERMISSIONS.ANOMALIES_VIEW },
  ].filter((item) => !item.permission || hasPermission(item.permission)), [hasPermission])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      switch (tab) {
        case 'sales':
          setSales(await getSalesAnalytics(period))
          break
        case 'forecast':
          setForecast(await getMonthlyForecast())
          break
        case 'customers':
          setCustomers(await getCustomerInsights())
          break
        case 'inventory':
          setInventory(await getInventoryInsights(period, inventoryPage))
          break
        case 'recommendations': {
          const result = await getRecommendations()
          setRecommendations(result.recommendations)
          break
        }
        case 'alerts': {
          const result = await getAnomalies()
          setAnomalies(result.anomalies)
          break
        }
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Unable to load business intelligence'))
    } finally {
      setLoading(false)
    }
  }, [inventoryPage, period, tab])

  useEffect(() => {
    void load()
  }, [load])

  const handleGenerate = async () => {
    setGenerating(true)
    setError('')
    try {
      await generateIntelligence()
      await load()
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Unable to generate intelligence'))
    } finally {
      setGenerating(false)
    }
  }

  const runAction = async (key: string, action: () => Promise<unknown>) => {
    setPendingAction(key)
    setError('')
    try {
      await action()
      await load()
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Unable to update business intelligence'))
    } finally {
      setPendingAction('')
    }
  }

  const chartData = forecast
    ? [
        ...forecast.history.map((point) => ({
          label: point.label,
          actual: point.value,
          predicted: null as number | null,
        })),
        ...forecast.predictions.map((point) => ({
          label: point.label,
          actual: null as number | null,
          predicted: point.predicted,
        })),
      ]
    : []

  return (
    <div className="space-y-6">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">Business Intelligence</h1>
          <p className="mt-2 text-sm text-slate-400">
            Historical performance, demand estimates, customer behavior and review actions.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(tab === 'sales' || tab === 'inventory') && (
            <select
              aria-label="Analytics period"
              value={period}
              onChange={(event) => {
                setPeriod(event.target.value)
                setInventoryPage(1)
              }}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
            >
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
              <option value="6m">Last 6 months</option>
              <option value="12m">Last 12 months</option>
            </select>
          )}
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-200 hover:bg-slate-900 disabled:opacity-50"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
          <PermissionGuard permission={PERMISSIONS.RECOMMENDATIONS_MANAGE}>
            <button
              type="button"
              onClick={() => void handleGenerate()}
              disabled={generating}
              className="flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
            >
              {generating ? <RefreshCw size={16} className="animate-spin" /> : <Sparkles size={16} />}
              Generate insights
            </button>
          </PermissionGuard>
        </div>
      </section>

      <div role="tablist" aria-label="Business intelligence sections" className="flex gap-2 overflow-x-auto border-b border-slate-800 pb-2">
        {tabs.map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm ${
                tab === item.id
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <Icon size={16} />
              {item.label}
            </button>
          )
        })}
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className={`${cardClass} p-10 text-center text-sm text-slate-400`}>
          <RefreshCw className="mx-auto animate-spin text-violet-400" />
          <p className="mt-3">Loading {tabs.find((item) => item.id === tab)?.label.toLowerCase()}...</p>
        </div>
      ) : (
        <>
          {tab === 'sales' && sales && (
            <section className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard label="Paid revenue" value={formatCurrency(sales.summary.paidRevenue)} detail={formatChange(sales.comparison.revenueChangePercent)} icon={TrendingUp} color="text-emerald-400" />
                <MetricCard label="Orders" value={String(sales.summary.orderVolume)} detail={formatChange(sales.comparison.orderChangePercent)} icon={Boxes} color="text-blue-400" />
                <MetricCard label="Units sold" value={String(sales.summary.unitsSold)} detail={formatChange(sales.comparison.unitsChangePercent)} icon={BarChart3} color="text-violet-400" />
                <MetricCard label="Average order value" value={formatCurrency(sales.summary.averageOrderValue)} detail={`Based on ${sales.summary.orderVolume} orders placed`} icon={TrendingUp} color="text-amber-400" />
              </div>
              <div className="grid gap-6 xl:grid-cols-2">
                <div className={cardClass}>
                  <h2 className="mb-4 font-semibold text-white">Paid sales by day</h2>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={sales.series.daily}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="label" stroke="#64748b" minTickGap={24} />
                        <YAxis stroke="#64748b" />
                        <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155' }} />
                        <Line type="monotone" dataKey="revenue" name="Paid revenue (LKR)" stroke="#8b5cf6" strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <div className={cardClass}>
                  <h2 className="mb-4 font-semibold text-white">Top products by recorded sales</h2>
                  <div className="space-y-3">
                    {sales.topProducts.slice(0, 8).map((product) => (
                      <div key={product.productName} className="flex items-center justify-between gap-4 rounded-lg bg-slate-900 px-4 py-3">
                        <div>
                          <p className="text-sm font-medium text-white">{product.productName}</p>
                          <p className="text-xs text-slate-500">{product.quantity} units sold</p>
                        </div>
                        <p className="shrink-0 text-sm font-semibold text-emerald-400">{formatCurrency(product.paidRevenue)}</p>
                      </div>
                    ))}
                    {sales.topProducts.length === 0 && <p className="text-sm text-slate-500">No product sales recorded for this period.</p>}
                  </div>
                </div>
              </div>
            </section>
          )}

          {tab === 'forecast' && forecast && (
            <section className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-3">
                <MetricCard label="Forecast confidence" value={`${Math.round(forecast.confidence * 100)}%`} detail={forecast.confidenceLabel} icon={TrendingUp} color="text-violet-400" />
                
                <MetricCard
  label="Months with sales"
  value={String(forecast.historyPoints)}
  detail="Months with recorded paid revenue"
  icon={BarChart3}
  color="text-blue-400"
/>
              </div>
              <div className={cardClass}>
                <h2 className="font-semibold text-white">Historical actuals and future predictions</h2>
                <p className="mt-1 text-xs text-slate-500">Historical revenue is shown as actual; future values are model predictions.</p>
                <div className="mt-4 h-80">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="label" stroke="#64748b" minTickGap={24} />
                      <YAxis stroke="#64748b" />
                      <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155' }} />
                      <Legend />
                      <Line type="monotone" dataKey="actual" name="Actual revenue (LKR)" stroke="#10b981" strokeWidth={2} connectNulls={false} />
                      <Line type="monotone" dataKey="predicted" name="Predicted revenue (LKR)" stroke="#8b5cf6" strokeWidth={2} strokeDasharray="6 4" connectNulls={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
                <h3 className="text-sm font-semibold text-amber-300">Forecast limitations</h3>
                <p className="mt-2 text-sm text-slate-300">{forecast.summary}</p>
                <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-slate-400">
                  {forecast.limitations.map((limitation) => <li key={limitation}>{limitation}</li>)}
                </ul>
              </div>
            </section>
          )}

          {tab === 'customers' && customers && (
            <section className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard label="Customers" value={String(customers.summary.totalCustomers)} detail={`${customers.summary.customersWithPurchases} with purchases`} icon={Users} color="text-blue-400" />
                <MetricCard label="Repeat purchase rate" value={`${customers.summary.repeatPurchaseRate}%`} detail="Of purchasing customers" icon={TrendingUp} color="text-emerald-400" />
                <MetricCard label="Average spend" value={formatCurrency(customers.summary.averageCustomerSpend)} detail="Per purchasing customer" icon={BarChart3} color="text-violet-400" />
                <MetricCard label="Inactive customers" value={String(customers.summary.inactiveCustomers)} detail="Past the configured inactivity window" icon={AlertTriangle} color="text-amber-400" />
              </div>
              <div className="grid gap-6 xl:grid-cols-2">
                <div className={cardClass}>
                  <h2 className="mb-4 font-semibold text-white">RFM customer segments</h2>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={customers.segmentSummary}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="segment" stroke="#64748b" interval={0} angle={-15} textAnchor="end" height={65} />
                        <YAxis stroke="#64748b" />
                        <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155' }} />
                        <Bar dataKey="customerCount" name="Customers" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <div className={cardClass}>
                  <h2 className="mb-4 font-semibold text-white">Highest recorded customer spend</h2>
                  <div className="space-y-3">
                    {customers.topCustomers.slice(0, 8).map((customer) => (
                      <div key={customer.customerId} className="flex items-center justify-between gap-4 rounded-lg bg-slate-900 px-4 py-3">
                        <div>
                          <p className="text-sm font-medium text-white">{customer.name}</p>
                          <p className="text-xs text-slate-500">{customer.segment} · RFM {customer.rfmScore} · {customer.orderCount} orders</p>
                        </div>
                        <p className="shrink-0 text-sm font-semibold text-emerald-400">{formatCurrency(customer.totalSpent)}</p>
                      </div>
                    ))}
                    {customers.topCustomers.length === 0 && <p className="text-sm text-slate-500">No customer purchases recorded.</p>}
                  </div>
                </div>
              </div>
            </section>
          )}

          {tab === 'inventory' && inventory && (
            <section className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard label="Units in stock" value={String(inventory.summary.totalUnitsInStock)} detail="Active products" icon={Boxes} color="text-blue-400" />
                <MetricCard label="Fast-moving products" value={String(inventory.summary.fastMovingCount)} detail="Based on recent sales velocity" icon={TrendingUp} color="text-emerald-400" />
                <MetricCard label="Low / out of stock" value={String(inventory.summary.lowStockCount)} detail={`${inventory.summary.outOfStockCount} out of stock`} icon={AlertTriangle} color="text-amber-400" />
                <MetricCard label="Reorder suggestions" value={String(inventory.summary.needingReorderCount)} detail="Estimated demand coverage" icon={Boxes} color="text-violet-400" />
              </div>
              <div className={`${cardClass} overflow-x-auto`}>
                <h2 className="mb-4 font-semibold text-white">Product demand and stock position</h2>
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="text-xs uppercase text-slate-500">
                    <tr>
                      <th className="pb-3">Product</th>
                      <th className="pb-3">Units sold</th>
                      <th className="pb-3">Weekly velocity</th>
                      <th className="pb-3">Stock</th>
                      <th className="pb-3">Days remaining</th>
                      <th className="pb-3">Suggested reorder</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {inventory.products.map((product) => (
                      <tr key={product.productId}>
                        <td className="py-3 pr-4"><p className="font-medium text-white">{product.name}</p><p className="text-xs text-slate-500">{product.sku}</p></td>
                        <td className="py-3 text-slate-300">{product.unitsSold}</td>
                        <td className="py-3 text-slate-300">{product.weeklyVelocity}</td>
                        <td className="py-3 text-slate-300">{product.currentStock}</td>
                        <td className="py-3 text-slate-300">{product.daysOfInventoryRemaining ?? 'No recent demand'}</td>
                        <td className="py-3 font-medium text-violet-300">{product.suggestedReorderQuantity}</td>
                      </tr>
                    ))}
                    {inventory.products.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-slate-500">No active inventory products.</td></tr>}
                  </tbody>
                </table>
                <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-4 text-xs text-slate-400">
                  <span>{inventory.pagination.total} products · Page {inventory.pagination.page} of {inventory.pagination.totalPages}</span>
                  <div className="flex gap-2">
                    <button type="button" disabled={inventory.pagination.page <= 1} onClick={() => setInventoryPage((page) => page - 1)} className="rounded-lg border border-slate-700 px-3 py-2 hover:bg-slate-900 disabled:opacity-40">Previous</button>
                    <button type="button" disabled={inventory.pagination.page >= inventory.pagination.totalPages} onClick={() => setInventoryPage((page) => page + 1)} className="rounded-lg border border-slate-700 px-3 py-2 hover:bg-slate-900 disabled:opacity-40">Next</button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {tab === 'recommendations' && (
            <section className="space-y-3">
              {recommendations.map((item) => (
                <article key={item._id} className={cardClass}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="font-semibold text-white">{item.title}</h2>
                      <p className="mt-2 text-sm leading-relaxed text-slate-300">{item.description}</p>
                    </div>
                    <div className="flex gap-2 text-xs">
                      <span className="rounded-full bg-amber-500/10 px-2.5 py-1 uppercase text-amber-300">{item.priority}</span>
                      <span className="rounded-full bg-violet-500/10 px-2.5 py-1 text-violet-300">{Math.round(item.confidence * 100)}% confidence</span>
                    </div>
                  </div>
                  {item.reasoning && <p className="mt-3 text-xs text-slate-400">{item.reasoning}</p>}
                  <p className="mt-3 text-sm text-slate-200"><span className="font-medium text-slate-400">Suggested action: </span>{item.suggestedAction}</p>
                  <EvidenceList evidence={item.evidence} />
                  <div className="mt-4 flex flex-wrap gap-2">
                    <PermissionGuard permission={PERMISSIONS.RECOMMENDATIONS_MANAGE}>
                      <button type="button" disabled={pendingAction === item._id} onClick={() => void runAction(item._id, () => reviewRecommendation(item._id, 'accepted'))} className="flex items-center gap-1 rounded-lg bg-emerald-600/20 px-3 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-600/30 disabled:opacity-50"><Check size={14} />Accept</button>
                      <button type="button" disabled={pendingAction === item._id} onClick={() => void runAction(item._id, () => reviewRecommendation(item._id, 'rejected'))} className="flex items-center gap-1 rounded-lg bg-red-600/10 px-3 py-2 text-xs font-medium text-red-300 hover:bg-red-600/20 disabled:opacity-50"><X size={14} />Reject</button>
                      <button type="button" disabled={pendingAction === item._id} onClick={() => void runAction(item._id, () => reviewRecommendation(item._id, 'dismissed'))} className="flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-900 disabled:opacity-50">Dismiss</button>
                    </PermissionGuard>
                  </div>
                </article>
              ))}
              {recommendations.length === 0 && <div className={cardClass}><p className="text-sm text-slate-400">No open recommendations. Generate insights to evaluate current business signals.</p></div>}
            </section>
          )}

          {tab === 'alerts' && (
            <section className="space-y-3">
              {anomalies.map((item) => (
                <article key={item._id} className={cardClass}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="font-semibold text-white">{item.title}</h2>
                      <p className="mt-2 text-sm text-slate-300">{item.message}</p>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-xs uppercase ${
                      item.severity === 'critical' || item.severity === 'high'
                        ? 'bg-red-500/10 text-red-300'
                        : 'bg-amber-500/10 text-amber-300'
                    }`}>{item.severity}</span>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-slate-400">{item.explanation}</p>
                  <p className="mt-3 text-sm text-slate-200"><span className="font-medium text-slate-400">Recommended review: </span>{item.recommendedAction}</p>
                  <dl className="mt-4 grid gap-2 sm:grid-cols-2">
                    {Object.entries(item.evidence ?? {}).map(([label, value]) => (
                      <div key={label} className="rounded-lg bg-slate-900 px-3 py-2">
                        <dt className="text-xs text-slate-500">{label}</dt>
                        <dd className="mt-1 text-sm text-slate-200">{evidenceValue(value)}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="mt-4 flex gap-2">
                    <PermissionGuard permission={PERMISSIONS.ANOMALIES_MANAGE}>
                      {item.status === 'active' && <button type="button" disabled={pendingAction === item._id} onClick={() => void runAction(item._id, () => updateAnomalyStatus(item._id, 'acknowledge'))} className="flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-200 hover:bg-slate-900 disabled:opacity-50"><CircleCheck size={14} />Acknowledge</button>}
                      {item.status !== 'resolved' && <button type="button" disabled={pendingAction === item._id} onClick={() => void runAction(item._id, () => updateAnomalyStatus(item._id, 'resolve'))} className="flex items-center gap-1 rounded-lg bg-emerald-600/20 px-3 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-600/30 disabled:opacity-50"><Check size={14} />Resolve</button>}
                    </PermissionGuard>
                  </div>
                </article>
              ))}
              {anomalies.length === 0 && <div className={cardClass}><p className="text-sm text-slate-400">No active predictive alerts.</p></div>}
            </section>
          )}
        </>
      )}
    </div>
  )
}
