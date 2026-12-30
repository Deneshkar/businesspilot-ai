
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

export interface OutstandingOrder {
  orderNumber: string
  totalAmount: number
  amountPaid: number
  outstandingBalance: number
  paymentStatus?: string
  status?: string
  customer?: string
}

export interface FinancialReconciliation {
  reconciliation: {
    totalOrders: number
    totalRevenue: number
    recordedPaymentsTotal: number
    totalPaidOrders: number
    totalUnpaidOrders: number
    outstandingBalances: OutstandingOrder[]
    unpaidAndPartiallyPaid: OutstandingOrder[]
  }
  summary: {
    totalOrders: number
    totalRevenue: number
    totalOutstanding: number
  }
}

export interface InventoryValuation {
  inventoryValuation: {
    totalProducts: number
    totalUnitsInStock: number
    totalValue: number
    valueBasedOn: string
    lowStockItems: {
      name: string
      sku: string
      quantity: number
      lowStockThreshold: number
      currentValue: number
    }[]
  }
}

export const getFinancialReconciliation = async (
  from?: string,
  to?: string
): Promise<FinancialReconciliation> => {
  const response = await api.get('/reports/financial-reconciliation', {
    params: { ...(from ? { from } : {}), ...(to ? { to } : {}) },
  })

  return response.data.data
}

export const getInventoryValuation =
  async (): Promise<InventoryValuation> => {
    const response = await api.get('/reports/inventory-valuation')
    return response.data.data
  }
