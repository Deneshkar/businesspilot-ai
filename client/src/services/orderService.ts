
import api from './api'

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'completed'
  | 'cancelled'

export type PaymentStatus =
  | 'unpaid'
  | 'partially_paid'
  | 'paid'
  | 'refunded'

export type PaymentMethod =
  | 'cash'
  | 'card'
  | 'bank_transfer'

export interface OrderItem {
  productId: string
  productName: string
  sku: string
  quantity: number
  unitPrice: number
  subtotal: number
}

export interface Payment {
  _id: string
  amount: number
  method: PaymentMethod
  reference?: string
  recordedBy: string
  paidAt: string
}

export interface Order {
  _id: string
  orderNumber: string
  customerId: {
    _id: string
    name: string
    email?: string
  } | string
  items: OrderItem[]
  totalAmount: number
  amountPaid: number
  payments: Payment[]
  status: OrderStatus
  paymentStatus: PaymentStatus
  notes?: string
  createdAt: string
}

export interface CreateOrderData {
  customerId: string
  items: {
    productId: string
    quantity: number
  }[]
  notes?: string
}

export interface RecordPaymentData {
  amount: number
  method: PaymentMethod
  reference?: string
}

export const getOrders = async (): Promise<Order[]> => {
  const response = await api.get('/orders')
  return response.data.data
}

export const createOrder = async (
  data: CreateOrderData
): Promise<Order> => {
  const response = await api.post('/orders', data)
  return response.data.data
}

export const updateOrderStatus = async (
  id: string,
  status: OrderStatus
): Promise<Order> => {
  const response = await api.patch(`/orders/${id}/status`, { status })
  return response.data.data
}

export const recordOrderPayment = async (
  id: string,
  data: RecordPaymentData
): Promise<Order> => {
  const response = await api.post(`/orders/${id}/payments`, data)
  return response.data.data
}
