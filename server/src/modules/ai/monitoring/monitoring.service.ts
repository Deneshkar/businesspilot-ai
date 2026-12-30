import crypto from 'node:crypto'
import mongoose from 'mongoose'

import Approval from '../../../models/Approval'
import Business from '../../../models/Business'
import BusinessAlert, { type AlertType } from '../../../models/BusinessAlert'
import Order from '../../../models/Order'
import Product from '../../../models/Product'
import { PERMISSIONS, type Permission } from '../../../config/permissions'
import { emitBusinessEvent } from '../../automation/automation.service'
import type { AutomationEventType } from '../../automation/automation.service'

const hash = (value: string): string =>
  crypto.createHash('sha1').update(value).digest('hex').slice(0, 40)

const dayKey = (date = new Date()): string =>
  date.toISOString().slice(0, 10)

const readPositiveNumber = (name: string, fallback: number): number => {
  const raw = process.env[name]
  const value = raw ? Number(raw) : Number.NaN
  return Number.isFinite(value) && value > 0 ? value : fallback
}

export const ALERT_PERMISSIONS: Record<AlertType, Permission> = {
  low_stock: PERMISSIONS.INVENTORY_VIEW,
  unusual_sales: PERMISSIONS.REPORTS_VIEW,
  pending_orders: PERMISSIONS.ORDERS_VIEW,
  overdue_payments: PERMISSIONS.PAYMENTS_VIEW,
  pending_approvals: PERMISSIONS.APPROVALS_VIEW,
}

const EVENT_TYPE_FOR_ALERT: Record<AlertType, AutomationEventType> = {
  low_stock: 'low_stock_alert',
  unusual_sales: 'unusual_sales_alert',
  pending_orders: 'pending_orders_alert',
  overdue_payments: 'overdue_payments_alert',
  pending_approvals: 'pending_approvals_alert',
}

interface AlertInput {
  businessId: string
  type: AlertType
  severity: 'info' | 'warning' | 'critical'
  title: string
  message: string
  explanation: string
  recommendedAction: string
  deduplicationKey: string
  metadata: Record<string, unknown>
}

const createAlertIfNew = async (
  input: AlertInput
): Promise<boolean> => {
  const result = await BusinessAlert.updateOne(
    {
      businessId: input.businessId,
      type: input.type,
      deduplicationKey: input.deduplicationKey,
    },
    {
      $setOnInsert: {
        businessId: input.businessId,
        type: input.type,
        severity: input.severity,
        title: input.title,
        message: input.message,
        explanation: input.explanation,
        recommendedAction: input.recommendedAction,
        deduplicationKey: input.deduplicationKey,
        metadata: input.metadata,
        status: 'active',
        detectedAt: new Date(),
      },
    },
    { upsert: true }
  )

  const created = result.upsertedCount === 1

  if (created) {
    try {
      await emitBusinessEvent(
        input.businessId,
        EVENT_TYPE_FOR_ALERT[input.type],
        {
          alertType: input.type,
          severity: input.severity,
          title: input.title,
          message: input.message,
          recommendedAction: input.recommendedAction,
        },
        input.deduplicationKey
      )
    } catch (error) {
      console.error('Monitoring automation event error:', error)
    }
  }

  return created
}

const monitorLowStock = async (
  businessId: string
): Promise<number> => {
  const products = await Product.find({
    businessId,
    isActive: true,
    $expr: { $lte: ['$quantity', '$lowStockThreshold'] },
  })
    .select('name sku quantity lowStockThreshold')
    .sort({ quantity: 1 })
    .limit(50)
    .lean()

  if (products.length === 0) {
    return 0
  }

  const key = hash(
    products
      .map((product) => `${product._id}:${product.quantity}`)
      .sort()
      .join(',')
  )
  const anyOut = products.some((product) => product.quantity <= 0)
  const preview = products
    .slice(0, 5)
    .map(
      (product) =>
        `${product.name} (${product.quantity}/${product.lowStockThreshold})`
    )
    .join(', ')

  const created = await createAlertIfNew({
    businessId,
    type: 'low_stock',
    severity: anyOut ? 'critical' : 'warning',
    title: `Low stock: ${products.length} product(s) need attention`,
    message: `At or below threshold: ${preview}${products.length > 5 ? ', ...' : ''}`,
    explanation:
      'These active products are at or below their configured low-stock threshold.',
    recommendedAction:
      'Review these products and prepare stock adjustment requests for approval.',
    deduplicationKey: `low-stock:${key}`,
    metadata: {
      count: products.length,
      products: products.map((product) => ({
        productId: String(product._id),
        name: product.name,
        sku: product.sku,
        quantity: product.quantity,
        lowStockThreshold: product.lowStockThreshold,
      })),
    },
  })

  return created ? 1 : 0
}

const monitorUnusualSales = async (
  businessId: string
): Promise<number> => {
  const now = new Date()
  const since = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  const baselineStart = new Date(now.getTime() - 8 * 24 * 60 * 60 * 1000)

  const [recent, baseline] = await Promise.all([
    Order.aggregate([
      {
        $match: {
          businessId: new mongoose.Types.ObjectId(businessId),
          status: { $ne: 'cancelled' },
          amountPaid: { $gt: 0 },
          createdAt: { $gte: since },
        },
      },
      { $group: { _id: null, revenue: { $sum: '$amountPaid' } } },
    ]),
    Order.aggregate([
      {
        $match: {
          businessId: new mongoose.Types.ObjectId(businessId),
          status: { $ne: 'cancelled' },
          amountPaid: { $gt: 0 },
          createdAt: { $gte: baselineStart, $lt: since },
        },
      },
      { $group: { _id: null, revenue: { $sum: '$amountPaid' } } },
    ]),
  ])

  const recentRevenue = recent[0]?.revenue ?? 0
  const baselineRevenue = baseline[0]?.revenue ?? 0

  if (baselineRevenue <= 0) {
    return 0
  }

  const baselineDailyAverage = baselineRevenue / 7

  if (baselineDailyAverage <= 0) {
    return 0
  }

  const ratio = recentRevenue / baselineDailyAverage
  const high = ratio >= 2
  const low = ratio <= 0.5

  if (!high && !low) {
    return 0
  }

  const direction = high ? 'spike' : 'drop'
  const created = await createAlertIfNew({
    businessId,
    type: 'unusual_sales',
    severity: high ? 'warning' : 'warning',
    title: `Unusual sales activity: ${high ? 'spike' : 'drop'} detected`,
    message: `Paid revenue in the last 24h is ${recentRevenue} vs a 7-day daily average of ${baselineDailyAverage.toFixed(2)}.`,
    explanation:
      'This rule compares the last 24 hours of paid revenue against the previous 7-day daily average. A deviation of 2x or more, or 50% or less, triggers this alert.',
    recommendedAction:
      'Review recent orders and sales activity to confirm whether this change is expected.',
    deduplicationKey: `unusual-sales:${dayKey(now)}:${direction}`,
    metadata: {
      direction,
      recentRevenue,
      baselineDailyAverage,
      ratio,
    },
  })

  return created ? 1 : 0
}

const monitorPendingOrders = async (
  businessId: string
): Promise<number> => {
  const orders = await Order.find({
    businessId,
    status: { $in: ['pending', 'confirmed'] },
  })
    .select('orderNumber status totalAmount createdAt')
    .sort({ createdAt: 1 })
    .limit(100)
    .lean()

  if (orders.length === 0) {
    return 0
  }

  const key = hash(
    orders
      .map((order) => `${order._id}:${order.status}`)
      .sort()
      .join(',')
  )
  const staleCount = orders.filter(
    (order) =>
      Date.now() - new Date(order.createdAt).getTime() > 24 * 60 * 60 * 1000
  ).length

  const created = await createAlertIfNew({
    businessId,
    type: 'pending_orders',
    severity: staleCount > 0 ? 'warning' : 'info',
    title: `${orders.length} order(s) awaiting action`,
    message: `${orders.length} order(s) are pending or confirmed and have not been completed.${staleCount > 0 ? ` ${staleCount} have been waiting over 24 hours.` : ''}`,
    explanation:
      'Orders in pending or confirmed status require an employee to confirm or complete them.',
    recommendedAction:
      'Review pending and confirmed orders and take the next action.',
    deduplicationKey: `pending-orders:${key}`,
    metadata: {
      count: orders.length,
      staleCount,
      orders: orders.map((order) => ({
        orderId: String(order._id),
        orderNumber: order.orderNumber,
        status: order.status,
        totalAmount: order.totalAmount,
      })),
    },
  })

  return created ? 1 : 0
}

const monitorOverduePayments = async (
  businessId: string
): Promise<number> => {
  const overdueDays = readPositiveNumber('PAYMENT_OVERDUE_DAYS', 7)
  const cutoff = new Date(
    Date.now() - overdueDays * 24 * 60 * 60 * 1000
  )

  const orders = await Order.find({
    businessId,
    status: { $ne: 'cancelled' },
    paymentStatus: { $in: ['unpaid', 'partially_paid'] },
    createdAt: { $lte: cutoff },
    $expr: { $gt: [{ $subtract: ['$totalAmount', '$amountPaid'] }, 0] },
  })
    .populate('customerId', 'name')
    .select('orderNumber totalAmount amountPaid paymentStatus createdAt')
    .sort({ createdAt: 1 })
    .limit(100)
    .lean()

  if (orders.length === 0) {
    return 0
  }

  const key = hash(
    orders
      .map(
        (order) =>
          `${order._id}:${order.totalAmount - order.amountPaid}`
      )
      .sort()
      .join(',')
  )
  const totalOutstanding = orders.reduce(
    (sum, order) => sum + (order.totalAmount - order.amountPaid),
    0
  )

  const created = await createAlertIfNew({
    businessId,
    type: 'overdue_payments',
    severity: 'warning',
    title: `${orders.length} order(s) have overdue outstanding balances`,
    message: `${orders.length} order(s) older than ${overdueDays} days still have outstanding balances totaling ${totalOutstanding}.`,
    explanation:
      'These non-cancelled orders have unpaid or partially paid balances and were created more than the configured overdue window ago.',
    recommendedAction:
      'Follow up with customers about outstanding balances.',
    deduplicationKey: `overdue-payments:${key}`,
    metadata: {
      count: orders.length,
      totalOutstanding,
      orders: orders.map((order) => ({
        orderId: String(order._id),
        orderNumber: order.orderNumber,
        outstandingBalance: order.totalAmount - order.amountPaid,
        paymentStatus: order.paymentStatus,
      })),
    },
  })

  return created ? 1 : 0
}

const monitorPendingApprovals = async (
  businessId: string
): Promise<number> => {
  await Approval.updateMany(
    {
      businessId,
      status: 'pending',
      expiresAt: { $lte: new Date() },
    },
    { $set: { status: 'expired' } }
  )

  const approvals = await Approval.find({
    businessId,
    status: 'pending',
  })
    .select('type title risk createdAt')
    .sort({ createdAt: 1 })
    .limit(100)
    .lean()

  if (approvals.length === 0) {
    return 0
  }

  const key = hash(
    approvals
      .map((approval) => String(approval._id))
      .sort()
      .join(',')
  )

  const created = await createAlertIfNew({
    businessId,
    type: 'pending_approvals',
    severity: 'info',
    title: `${approvals.length} approval request(s) pending`,
    message: `${approvals.length} approval request(s) are waiting for an Owner or Admin decision.`,
    explanation:
      'Sensitive operations requested by employees or the AI agent require Owner/Admin approval.',
    recommendedAction: 'Review pending approval requests.',
    deduplicationKey: `pending-approvals:${key}`,
    metadata: {
      count: approvals.length,
      approvals: approvals.map((approval) => ({
        approvalId: String(approval._id),
        type: approval.type,
        title: approval.title,
        risk: approval.risk,
      })),
    },
  })

  return created ? 1 : 0
}

export const runMonitoringForBusiness = async (businessId: string) => {
  const results = await Promise.all([
    monitorLowStock(businessId),
    monitorUnusualSales(businessId),
    monitorPendingOrders(businessId),
    monitorOverduePayments(businessId),
    monitorPendingApprovals(businessId),
  ])

  return {
    businessId,
    alertsCreated: results.reduce((sum, value) => sum + value, 0),
  }
}

export const runAllMonitoring = async () => {
  const businesses = await Business.find({ isActive: true })
    .select('_id')
    .lean()

  const results = []

  for (const business of businesses) {
    try {
      results.push(
        await runMonitoringForBusiness(String(business._id))
      )
    } catch (error) {
      console.error('Monitoring run error:', error)
    }
  }

  return {
    businessCount: businesses.length,
    alertsCreated: results.reduce(
      (sum, result) => sum + result.alertsCreated,
      0
    ),
    results,
  }
}

export const getAlertsForActor = async (
  businessId: string,
  permissions: readonly Permission[],
  limit = 50
) => {
  const allowedTypes = (
    Object.keys(ALERT_PERMISSIONS) as AlertType[]
  ).filter((type) => permissions.includes(ALERT_PERMISSIONS[type]))

  if (allowedTypes.length === 0) {
    return []
  }

  return BusinessAlert.find({
    businessId,
    type: { $in: allowedTypes },
    status: { $ne: 'resolved' },
  })
    .sort({ createdAt: -1 })
    .limit(Math.min(Math.max(limit, 1), 100))
}

export const acknowledgeAlert = async (
  businessId: string,
  alertId: string
) => {
  if (!mongoose.isValidObjectId(alertId)) {
    return null
  }

  return BusinessAlert.findOneAndUpdate(
    { _id: alertId, businessId },
    { $set: { status: 'acknowledged' } },
    { new: true }
  )
}
