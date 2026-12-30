import crypto from 'node:crypto'
import mongoose from 'mongoose'

import AutomationEvent from '../../models/AutomationEvent'
import Order from '../../models/Order'
import Product from '../../models/Product'
import Approval from '../../models/Approval'

const N8N_WEBHOOK_URL = process.env.N8N_WEBHOOK_URL
const N8N_WEBHOOK_SECRET = process.env.N8N_WEBHOOK_SECRET

export type AutomationEventType =
  | 'low_stock_alert'
  | 'new_order'
  | 'payment_recorded'
  | 'approval_requested'
  | 'daily_sales_summary'
  | 'pending_payment_reminder'
  | 'unusual_sales_alert'
  | 'pending_orders_alert'
  | 'overdue_payments_alert'
  | 'pending_approvals_alert'

export const signWebhookPayload = (
  payload: string,
  secret: string
): string =>
  crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('hex')

export const verifyWebhookSignature = (
  payload: string,
  signature: string | undefined,
  secret: string | undefined = N8N_WEBHOOK_SECRET
): boolean => {
  if (!signature || !secret) {
    return false
  }

  const expected = signWebhookPayload(payload, secret)

  try {
    return crypto.timingSafeEqual(
      Buffer.from(expected),
      Buffer.from(signature)
    )
  } catch {
    return false
  }
}

const deliverToN8n = async (event: {
  _id: unknown
  businessId: unknown
  type: string
  payload: unknown
}) => {
  if (!N8N_WEBHOOK_URL) {
    return { delivered: false, error: 'N8N_WEBHOOK_URL is not configured' }
  }

  try {
    const body = JSON.stringify({
      eventId: event._id,
      type: event.type,
      businessId: event.businessId,
      payload: event.payload,
      occurredAt: new Date().toISOString(),
    })

    const signature = N8N_WEBHOOK_SECRET
      ? signWebhookPayload(body, N8N_WEBHOOK_SECRET)
      : undefined

    const response = await fetch(N8N_WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(signature ? { 'X-Shalora-Signature': signature } : {}),
      },
      body,
    })

    if (!response.ok) {
      return {
        delivered: false,
        error: `Webhook responded with status ${response.status}`,
        body,
      }
    }

    return { delivered: true, body }
  } catch (error) {
    return {
      delivered: false,
      error:
        error instanceof Error
          ? error.message
          : 'Webhook delivery failed',
    }
  }
}

export const emitBusinessEvent = async (
  businessId: string,
  type: AutomationEventType,
  payload: Record<string, unknown>,
  deduplicationKey: string
) => {
  // Deduplicate: only one event per business/type/key.
  let event
  try {
    event = await AutomationEvent.create({
      businessId,
      type,
      deduplicationKey,
      payload,
    })
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      error.code === 11000
    ) {
      return existingEvent(businessId, type, deduplicationKey)
    }
    throw error
  }

  const delivery = await deliverToN8n({
    _id: event._id,
    businessId: event.businessId,
    type: event.type,
    payload: event.payload,
  })

  await AutomationEvent.updateOne(
    { _id: event._id },
    {
      $set: {
        status: delivery.delivered ? 'delivered' : 'failed',
        attempts: 1,
        lastError: delivery.delivered ? undefined : delivery.error,
        deliveredAt: delivery.delivered ? new Date() : undefined,
      },
    }
  )

  return event
}

const existingEvent = async (
  businessId: string,
  type: AutomationEventType,
  deduplicationKey: string
) => {
  return AutomationEvent.findOne({
    businessId,
    type,
    deduplicationKey,
  })
}

// Ders: Scheduled/derived automation helpers

export const buildDailySalesSummary = async (businessId: string) => {
  const startOfDay = new Date()
  startOfDay.setUTCHours(0, 0, 0, 0)

  const endOfDay = new Date(startOfDay)
  endOfDay.setUTCDate(endOfDay.getUTCDate() + 1)

  const [ordersToday, paidToday, revenueResult] = await Promise.all([
    Order.countDocuments({
      businessId,
      createdAt: { $gte: startOfDay, $lt: endOfDay },
    }),
    Order.countDocuments({
      businessId,
      status: { $ne: 'cancelled' },
      amountPaid: { $gt: 0 },
      createdAt: { $gte: startOfDay, $lt: endOfDay },
    }),
    Order.aggregate([
      {
        $match: {
          businessId: new mongoose.Types.ObjectId(businessId),
          status: { $ne: 'cancelled' },
          amountPaid: { $gt: 0 },
          createdAt: { $gte: startOfDay, $lt: endOfDay },
        },
      },
      {
        $group: {
          _id: null,
          revenue: { $sum: '$amountPaid' },
        },
      },
    ]),
  ])

  return {
    businessId,
    date: startOfDay.toISOString().slice(0, 10),
    orderCount: ordersToday,
    paidOrderCount: paidToday,
    revenue: revenueResult[0]?.revenue ?? 0,
  }
}

export const findPendingPayments = async (businessId: string) => {
  const orders = await Order.find({
    businessId,
    status: { $ne: 'cancelled' },
    paymentStatus: { $in: ['unpaid', 'partially_paid'] },
  })
    .populate('customerId', 'name email phone')
    .sort({ createdAt: -1 })
    .limit(100)

  return orders.map((order) => ({
    orderNumber: order.orderNumber,
    customer: (order.customerId as unknown as { name?: string })?.name,
    totalAmount: order.totalAmount,
    amountPaid: order.amountPaid,
    outstandingBalance: order.totalAmount - order.amountPaid,
    paymentStatus: order.paymentStatus,
    createdAt: order.createdAt,
  }))
}

export const emitLowStockAlert = async (
  businessId: string,
  product: {
    _id: unknown
    name: string
    sku: string
    quantity: number
    lowStockThreshold: number
  }
) => {
  return emitBusinessEvent(
    businessId,
    'low_stock_alert',
    {
      productId: String(product._id),
      name: product.name,
      sku: product.sku,
      quantity: product.quantity,
      lowStockThreshold: product.lowStockThreshold,
    },
    `low-stock:${String(product._id)}:${product.quantity}`
  )
}

export const emitLowStockAlertIfNeeded = async (
  businessId: string,
  product: {
    _id: unknown
    name: string
    sku: string
    quantity: number
    lowStockThreshold: number
  }
): Promise<void> => {
  if (product.quantity > product.lowStockThreshold) {
    return
  }

  try {
    await emitLowStockAlert(businessId, product)
  } catch (error) {
    console.error('Low stock alert error:', error)
  }
}

export const emitNewOrderEvent = async (
  businessId: string,
  order: {
    _id: unknown
    orderNumber: string
    totalAmount: number
    customerId?: unknown
  }
) => {
  return emitBusinessEvent(
    businessId,
    'new_order',
    {
      orderId: String(order._id),
      orderNumber: order.orderNumber,
      totalAmount: order.totalAmount,
    },
    `new-order:${String(order._id)}`
  )
}

export const emitPaymentEvent = async (
  businessId: string,
  order: {
    _id: unknown
    orderNumber: string
    amountPaid: number
    totalAmount: number
    paymentStatus: string
  },
  paymentAmount: number,
  paymentMethod: string
) => {
  return emitBusinessEvent(
    businessId,
    'payment_recorded',
    {
      orderId: String(order._id),
      orderNumber: order.orderNumber,
      paymentAmount,
      paymentMethod,
      amountPaid: order.amountPaid,
      totalAmount: order.totalAmount,
      paymentStatus: order.paymentStatus,
    },
    `payment:${String(order._id)}:${order.amountPaid}:${paymentAmount}`
  )
}

export const emitApprovalEvent = async (
  businessId: string,
  approval: {
    _id: unknown
    type: string
    title: string
    risk: string
  }
) => {
  return emitBusinessEvent(
    businessId,
    'approval_requested',
    {
      approvalId: String(approval._id),
      type: approval.type,
      title: approval.title,
      risk: approval.risk,
    },
    `approval:${String(approval._id)}`
  )
}

export const emitDailySalesSummary = async (businessId: string) => {
  const summary = await buildDailySalesSummary(businessId)
  return emitBusinessEvent(
    businessId,
    'daily_sales_summary',
    summary as unknown as Record<string, unknown>,
    `daily-summary:${summary.date}`
  )
}

export const emitPendingPaymentReminder = async (businessId: string) => {
  const pending = await findPendingPayments(businessId)
  const totalOutstanding = pending.reduce(
    (sum, item) => sum + item.outstandingBalance,
    0
  )
  return emitBusinessEvent(
    businessId,
    'pending_payment_reminder',
    {
      pendingCount: pending.length,
      totalOutstanding,
      orders: pending,
    },
    `pending-payment:${new Date().toISOString().slice(0, 10)}`
  )
}

export const getAutomationEvents = async (businessId: string) => {
  return AutomationEvent.find({ businessId })
    .sort({ createdAt: -1 })
    .limit(100)
}