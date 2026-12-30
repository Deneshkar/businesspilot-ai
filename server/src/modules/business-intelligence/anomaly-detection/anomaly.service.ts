import mongoose from 'mongoose'

import Order from '../../../models/Order'
import Product from '../../../models/Product'
import StockMovement from '../../../models/StockMovement'
import BusinessAnomaly, {
  type AnomalySeverity,
  type AnomalyType,
} from '../../../models/BusinessAnomaly'
import {
  buildPaymentRevenueStages,
  listDays,
  round,
  type DateRangeInput,
} from '../analytics/analytics.helpers'
import {
  detectAbnormalInventoryMovements,
  detectUnusualOrderActivity,
  detectUnusualPayments,
  detectUnusualSales,
  type AnomalyCandidate,
} from './anomaly.rules'
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../../../utils/errors'

const DAY_MS = 24 * 60 * 60 * 1000
const toObjectId = (businessId: string) =>
  new mongoose.Types.ObjectId(businessId)

const getPaidRevenueSeries = async (
  businessId: string,
  from: Date,
  to: Date
) => {
  const rows = await Order.aggregate([
    ...buildPaymentRevenueStages(businessId, from, to),
    {
      $group: {
        _id: {
          $dateToString: {
            format: '%Y-%m-%d',
            date: '$effectivePaidAt',
            timezone: 'UTC',
          },
        },
        value: { $sum: '$effectiveAmount' },
      },
    },
  ])
  const byDay = new Map<string, number>()
  for (const row of rows) {
    if (typeof row._id === 'string') {
      byDay.set(row._id, round(Number(row.value ?? 0)))
    }
  }
  return listDays(from, to).map((dayKey) => ({
    periodStart: new Date(`${dayKey}T00:00:00.000Z`),
    value: byDay.get(dayKey) ?? 0,
  }))
}

const getOrderValueSeries = async (
  businessId: string,
  from: Date,
  to: Date
) => {
  const rows = await Order.aggregate([
    {
      $match: {
        businessId: toObjectId(businessId),
        status: { $ne: 'cancelled' },
        createdAt: { $gte: from, $lte: to },
      },
    },
    {
      $group: {
        _id: {
          $dateToString: {
            format: '%Y-%m-%d',
            date: '$createdAt',
            timezone: 'UTC',
          },
        },
        value: { $sum: '$totalAmount' },
      },
    },
  ])
  const byDay = new Map<string, number>()
  for (const row of rows) {
    if (typeof row._id === 'string') {
      byDay.set(row._id, round(Number(row.value ?? 0)))
    }
  }
  return listDays(from, to).map((dayKey) => ({
    periodStart: new Date(`${dayKey}T00:00:00.000Z`),
    value: byDay.get(dayKey) ?? 0,
  }))
}

const getOrderSeries = async (
  businessId: string,
  from: Date,
  to: Date
) => {
  const rows = await Order.aggregate([
    {
      $match: {
        businessId: toObjectId(businessId),
        status: { $ne: 'cancelled' },
        createdAt: { $gte: from, $lte: to },
      },
    },
    {
      $group: {
        _id: {
          $dateToString: {
            format: '%Y-%m-%d',
            date: '$createdAt',
            timezone: 'UTC',
          },
        },
        value: { $sum: 1 },
      },
    },
  ])
  const byDay = new Map<string, number>()
  for (const row of rows) {
    if (typeof row._id === 'string') {
      byDay.set(row._id, Number(row.value ?? 0))
    }
  }
  return listDays(from, to).map((dayKey) => ({
    periodStart: new Date(`${dayKey}T00:00:00.000Z`),
    value: byDay.get(dayKey) ?? 0,
  }))
}

const getMovementAggregates = async (
  businessId: string,
  from: Date,
  to: Date
) => {
  const rows = await StockMovement.aggregate([
    {
      $match: {
        businessId: toObjectId(businessId),
        createdAt: { $gte: from, $lte: to },
      },
    },
    {
      $group: {
        _id: '$productId',
        movementCount: { $sum: 1 },
        stockoutEvents: {
          $sum: { $cond: [{ $lte: ['$newQuantity', 0] }, 1, 0] },
        },
        netChange: {
          $sum: { $subtract: ['$newQuantity', '$previousQuantity'] },
        },
      },
    },
  ])
  const result = new Map<
    string,
    { movementCount: number; stockoutEvents: number; netChange: number; productName?: string }
  >()
  for (const row of rows) {
    result.set(String(row._id), {
      movementCount: Number(row.movementCount ?? 0),
      stockoutEvents: Number(row.stockoutEvents ?? 0),
      netChange: Number(row.netChange ?? 0),
    })
  }

  if (result.size > 0) {
    const products = await Product.find({
      businessId: toObjectId(businessId),
      _id: { $in: [...result.keys()].map((id) => new mongoose.Types.ObjectId(id)) },
    }).select('name').lean()
    const names = new Map(
      products.map((product) => [String(product._id), product.name])
    )
    for (const [productId, data] of result) {
      data.productName = names.get(productId)
    }
  }
  return result
}

const previousRange = (from: Date, to: Date) => {
  const duration = to.getTime() - from.getTime()
  return {
    from: new Date(from.getTime() - duration - 1),
    to: new Date(from.getTime() - 1),
  }
}

const saveAnomalies = async (
  businessId: string,
  candidates: AnomalyCandidate[]
) => {
  let created = 0
  for (const candidate of candidates) {
    const result = await BusinessAnomaly.updateOne(
      {
        businessId: toObjectId(businessId),
        type: candidate.type,
        deduplicationKey: candidate.deduplicationKey,
      },
      {
        $setOnInsert: {
          businessId: toObjectId(businessId),
          type: candidate.type,
          severity: candidate.severity,
          title: candidate.title,
          message: candidate.message,
          explanation: candidate.explanation,
          recommendedAction: candidate.recommendedAction,
          evidence: candidate.evidence,
          deduplicationKey: candidate.deduplicationKey,
          entityType: candidate.entityType ?? null,
          entityId:
            candidate.entityId && mongoose.isValidObjectId(candidate.entityId)
              ? new mongoose.Types.ObjectId(candidate.entityId)
              : null,
          entityName: candidate.entityName ?? null,
          status: 'active',
          detectedAt: new Date(),
        },
      },
      { upsert: true }
    )
    if (result.upsertedCount === 1) created += 1
  }
  return created
}

export type AnomalyDetectionOptions = DateRangeInput & { userId?: string }

export const detectAnomaliesForBusiness = async (
  businessId: string,
  options: AnomalyDetectionOptions = {}
) => {
  const to = options.to ?? new Date()
  const from = options.from ?? new Date(to.getTime() - 30 * DAY_MS)
  if (from > to) throw new BadRequestError('from date must be before to date')

  const days = Math.max(1, Math.ceil((to.getTime() - from.getTime()) / DAY_MS))
  const baselineFrom = new Date(from.getTime() - days * DAY_MS)
  const previous = previousRange(from, to)

  const [salesSeries, paymentSeries, orderSeries, movements, previousMovements] =
    await Promise.all([
      getOrderValueSeries(businessId, baselineFrom, to),
      getPaidRevenueSeries(businessId, baselineFrom, to),
      getOrderSeries(businessId, baselineFrom, to),
      getMovementAggregates(businessId, from, to),
      getMovementAggregates(businessId, previous.from, previous.to),
    ])

  const movementEntries = [...movements.entries()].map(([productId, data]) => ({
    productId,
    productName: data.productName,
    movementCount: data.movementCount,
    stockoutEvents: data.stockoutEvents,
    netChange: data.netChange,
  }))
  const previousEntries = [...previousMovements.entries()].map(
    ([productId, data]) => ({
      productId,
      movementCount: data.movementCount,
      stockoutEvents: data.stockoutEvents,
    })
  )

  const candidates = [
    ...detectUnusualSales(salesSeries),
    ...detectUnusualPayments(paymentSeries),
    ...detectUnusualOrderActivity(orderSeries),
    ...detectAbnormalInventoryMovements(
      movementEntries,
      previousEntries,
      { periodKey: to.toISOString().slice(0, 10) }
    ),
  ]
  const created = await saveAnomalies(businessId, candidates)
  const byType: Record<string, number> = {}
  const bySeverity: Record<string, number> = {}
  for (const candidate of candidates) {
    byType[candidate.type] = (byType[candidate.type] ?? 0) + 1
    bySeverity[candidate.severity] =
      (bySeverity[candidate.severity] ?? 0) + 1
  }

  return {
    range: { from, to, days },
    anomalies: candidates,
    created,
    byType,
    bySeverity,
  }
}

export const listAnomalies = async (
  businessId: string,
  options: {
    type?: AnomalyType
    severity?: AnomalySeverity
    status?: 'active' | 'acknowledged' | 'resolved'
    limit?: number
  } = {}
) => {
  const filter: Record<string, unknown> = {
    businessId: toObjectId(businessId),
  }
  if (options.type) filter.type = options.type
  if (options.severity) filter.severity = options.severity
  if (options.status) filter.status = options.status
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 100)
  const items = await BusinessAnomaly.find(filter)
    .sort({ detectedAt: -1 })
    .limit(limit)
    .lean()
  return {
    count: items.length,
    anomalies: items.map((item) => ({
      ...item,
      _id: String(item._id),
      businessId: String(item.businessId),
      entityId: item.entityId ? String(item.entityId) : null,
    })),
  }
}

const updateAnomalyStatus = async (
  businessId: string,
  anomalyId: string,
  userId: string,
  status: 'acknowledged' | 'resolved'
) => {
  if (!mongoose.isValidObjectId(anomalyId)) {
    throw new BadRequestError('Invalid anomaly ID')
  }
  if (!mongoose.isValidObjectId(userId)) {
    throw new BadRequestError('Invalid user ID')
  }
  const identity = {
    _id: new mongoose.Types.ObjectId(anomalyId),
    businessId: toObjectId(businessId),
  }
  const statusFields =
    status === 'acknowledged'
      ? {
          status,
          acknowledgedBy: new mongoose.Types.ObjectId(userId),
          acknowledgedAt: new Date(),
        }
      : {
          status,
          resolvedBy: new mongoose.Types.ObjectId(userId),
          resolvedAt: new Date(),
        }
  const anomaly =
    status === 'acknowledged'
      ? await BusinessAnomaly.findOneAndUpdate(
          { ...identity, status: 'active' },
          { $set: statusFields },
          { returnDocument: 'after' }
        )
      : await BusinessAnomaly.findOneAndUpdate(
          { ...identity, status: { $in: ['active', 'acknowledged'] } },
          { $set: statusFields },
          { returnDocument: 'after' }
        )
  if (!anomaly) {
    const existing = await BusinessAnomaly.findOne({
      _id: new mongoose.Types.ObjectId(anomalyId),
      businessId: toObjectId(businessId),
    }).select('status').lean()
    if (!existing) throw new NotFoundError('Anomaly not found')
    throw new ConflictError(
      `Cannot ${status} an anomaly with status ${existing.status}`
    )
  }
  return anomaly
}

export const acknowledgeAnomaly = (
  businessId: string,
  anomalyId: string,
  userId: string
) => updateAnomalyStatus(businessId, anomalyId, userId, 'acknowledged')

export const resolveAnomaly = (
  businessId: string,
  anomalyId: string,
  userId: string
) => updateAnomalyStatus(businessId, anomalyId, userId, 'resolved')
