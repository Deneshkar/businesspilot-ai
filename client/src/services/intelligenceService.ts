import api from './api'

export interface SalesAnalytics {
  currency: string
  summary: {
    paidRevenue: number
    orderVolume: number
    paidOrderCount: number
    unitsSold: number
    averageOrderValue: number
  }
  comparison: {
    revenueChangePercent: number | null
    orderChangePercent: number | null
    unitsChangePercent: number | null
  }
  series: {
    daily: Array<{
      date: string
      label: string
      revenue: number
      orders: number
      units: number
    }>
    monthly: Array<{
      month: string
      label: string
      revenue: number
      orders: number
      units: number
    }>
  }
  topProducts: Array<{
    productName: string
    quantity: number
    paidRevenue: number
  }>
}

export interface InventoryInsights {
  summary: {
    totalUnitsInStock: number
    fastMovingCount: number
    slowMovingCount: number
    lowStockCount: number
    outOfStockCount: number
    needingReorderCount: number
  }
  products: Array<{
    productId: string
    name: string
    sku: string
    currentStock: number
    unitsSold: number
    weeklyVelocity: number
    daysOfInventoryRemaining: number | null
    suggestedReorderQuantity: number
    demandVsStock: string
  }>
  pagination: {
    page: number
    pageSize: number
    total: number
    totalPages: number
  }
}

export interface CustomerInsights {
  summary: {
    totalCustomers: number
    repeatPurchaseRate: number
    averageCustomerSpend: number
    inactiveCustomers: number
    customersWithPurchases: number
  }
  segmentSummary: Array<{
    segment: string
    customerCount: number
    totalSpent: number
  }>
  topCustomers: Array<{
    customerId: string
    name: string
    totalSpent: number
    orderCount: number
    segment: string
    rfmScore: string
  }>
}

export interface MonthlyForecast {
  history: Array<{
    periodStart: string
    label: string
    value: number
  }>
  predictions: Array<{
    periodStart: string
    label: string
    predicted: number
    lowerBound: number
    upperBound: number
  }>
  status: 'completed' | 'insufficient_data'
  historyPoints: number
  confidence: number
  confidenceLabel: 'low' | 'medium' | 'high'
  summary: string
  limitations: string[]
}

export interface BusinessRecommendation {
  _id: string
  title: string
  description: string
  reasoning: string | null
  suggestedAction: string
  priority: string
  confidence: number
  confidenceLabel: string
  evidence: Array<{ label: string; value: string; detail?: string }>
  status: string
}

export interface BusinessAnomaly {
  _id: string
  title: string
  message: string
  explanation: string
  recommendedAction: string
  severity: string
  evidence: Record<string, unknown>
  status: string
}

const getData = async <T>(path: string, params?: Record<string, string>) => {
  const response = await api.get(path, { params })
  return response.data.data as T
}

export const getSalesAnalytics = (period: string) =>
  getData<SalesAnalytics>('/intelligence/sales', { period })

export const getInventoryInsights = (period: string, page: number) =>
  getData<InventoryInsights>('/intelligence/inventory', {
    period,
    page: String(page),
    limit: '10',
  })

export const getCustomerInsights = () =>
  getData<CustomerInsights>('/intelligence/customers')

export const getMonthlyForecast = () =>
  getData<MonthlyForecast>('/intelligence/forecasts/monthly', {
    months: '6',
    store: 'false',
  })

export const getRecommendations = () =>
  getData<{ count: number; recommendations: BusinessRecommendation[] }>(
    '/intelligence/recommendations',
    { status: 'open', limit: '50' }
  )

export const getAnomalies = () =>
  getData<{ count: number; anomalies: BusinessAnomaly[] }>(
    '/intelligence/anomalies',
    { status: 'active', limit: '50' }
  )

export const generateIntelligence = async (): Promise<unknown> => {
  const response = await api.post('/intelligence/generate')
  return response.data.data
}

export const reviewRecommendation = async (
  recommendationId: string,
  status: 'accepted' | 'rejected' | 'dismissed'
) => {
  const response = await api.post(
    `/intelligence/recommendations/${recommendationId}/review`,
    { status }
  )
  return response.data.data as BusinessRecommendation
}

export const updateAnomalyStatus = async (
  anomalyId: string,
  status: 'acknowledge' | 'resolve'
) => {
  const response = await api.post(
    `/intelligence/anomalies/${anomalyId}/${status}`
  )
  return response.data.data as BusinessAnomaly
}
