import api from './api'

export interface DashboardSummary {
  totalProducts: number
  totalCustomers: number
  totalOrders: number
  totalRevenue: number
  lowStockCount: number
}

export interface LowStockProduct {
  _id: string
  name: string
  sku: string
  quantity: number
  lowStockThreshold: number
  category: string
}

export interface RecentOrder {
  _id: string
  orderNumber: string
  customerId: {
    _id: string
    name: string
  } | null
  totalAmount: number
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled'
  paymentStatus: 'unpaid' | 'partially_paid' | 'paid' | 'refunded'
  createdAt: string
}

export interface DashboardData {
  summary: DashboardSummary
  lowStockProducts: LowStockProduct[]
  recentOrders: RecentOrder[]
}

export const getDashboardData = async (): Promise<DashboardData> => {
  const response = await api.get('/reports/dashboard')
  return response.data.data
}