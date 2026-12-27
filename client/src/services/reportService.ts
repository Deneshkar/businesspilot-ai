
import api from './api'

export interface ReportSummary {
  totalRevenue: number
  totalOrders: number
  averageOrderValue: number
  paidOrderCount: number
  productsSold: number
}

export interface MonthlyRevenue {
  month: string
  revenue: number
}

export interface OrderDistribution {
  name: string
  value: number
}

export interface InventoryInsights {
  totalProducts: number
  totalUnitsInStock: number
  lowStockCount: number
  outOfStockCount: number
}

export interface AnalyticsReport {
  period: '6-months' | '12-months'
  summary: ReportSummary
  monthlyRevenue: MonthlyRevenue[]
  orderDistribution: OrderDistribution[]
  inventory: InventoryInsights
}

export const getAnalyticsReport = async (
  period: '6-months' | '12-months'
): Promise<AnalyticsReport> => {
  const response = await api.get('/reports/analytics', {
    params: { period },
  })

  return response.data.data
}
