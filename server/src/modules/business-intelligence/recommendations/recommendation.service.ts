import mongoose from 'mongoose'

import Order from '../../../models/Order'
import BusinessRecommendation, {
  type RecommendationPriority,
  type RecommendationStatus,
  type RecommendationType,
} from '../../../models/BusinessRecommendation'
import { BadRequestError, NotFoundError } from '../../../utils/errors'
import {
  getPreviousRange,
  resolveAnalyticsRange,
  round,
  startOfUtcDay,
  type DateRangeInput,
} from '../analytics/analytics.helpers'
import { getSalesAnalytics } from '../analytics/salesAnalytics.service'
import { getInventoryIntelligence } from '../analytics/inventoryAnalytics.service'
import { getCustomerInsights } from '../analytics/customerAnalytics.service'
import { PRIORITY_RANK } from './recommendation.model'

interface RecommendationCandidate {
  type: RecommendationType
  category: string
  title: string
  description: string
  reasoning: string
  suggestedAction: string
  priority: RecommendationPriority
  confidence: number
  confidenceLabel: 'low' | 'medium' | 'high'
  limitations: string[]
  evidence: Array<{ label: string; value: string; detail?: string }>
  relatedProductId?: string | null
  relatedCustomerId?: string | null
  deduplicationKey: string
  periodStart: Date
  periodEnd: Date
}

const confidenceLabelFor = (confidence: number) =>
  confidence >= 0.75 ? 'high' : confidence >= 0.5 ? 'medium' : 'low'

const isoWeekKey = (date: Date): string => {
  const target = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  )
  const dayNumber = target.getUTCDay() || 7
  target.setUTCDate(target.getUTCDate() + 4 - dayNumber)
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1))
  const weekNumber = Math.ceil(
    ((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7
  )
  return `${target.getUTCFullYear()}-W${String(weekNumber).padStart(2, '0')}`
}

const readOverdueDays = (): number => {
  const raw = process.env.PAYMENT_OVERDUE_DAYS
  const value = raw ? Number(raw) : Number.NaN
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 7
}

const getOutstandingSummary = async (
  businessId: string,
  from: Date,
  to: Date
) => {
  const rows = await Order.aggregate([
    {
      $match: {
        businessId: new mongoose.Types.ObjectId(businessId),
        status: { $ne: 'cancelled' },
        createdAt: { $gte: from, $lte: to },
      },
    },
    {
      $addFields: {
        outstanding: {
          $max: [
            0,
            {
              $subtract: [
                '$totalAmount',
                { $ifNull: ['$amountPaid', 0] },
              ],
            },
          ],
        },
      },
    },
    {
      $group: {
        _id: null,
        outstandingTotal: { $sum: '$outstanding' },
        unpaidOrderCount: {
          $sum: { $cond: [{ $gt: ['$outstanding', 0] }, 1, 0] },
        },
      },
    },
  ])

  return {
    outstandingTotal: round(rows[0]?.outstandingTotal ?? 0),
    unpaidOrderCount: Number(rows[0]?.unpaidOrderCount ?? 0),
  }
}

const buildCandidates = async (
  businessId: string,
  rangeInput: DateRangeInput
): Promise<RecommendationCandidate[]> => {
  const range = resolveAnalyticsRange(rangeInput)
  const previousRange = getPreviousRange(range)
  const periodBucket = isoWeekKey(new Date())

  const [
    sales,
    inventory,
    customers,
    currentOutstanding,
    previousOutstanding,
    overdueOrders,
    staleOrders,
  ] = await Promise.all([
    getSalesAnalytics(businessId, {
      from: range.from,
      to: range.to,
    }),
    getInventoryIntelligence(businessId, {
      from: range.from,
      to: range.to,
    }),
    getCustomerInsights(businessId, { includeContact: false }),
    getOutstandingSummary(businessId, range.from, range.to),
    getOutstandingSummary(
      businessId,
      previousRange.from,
      previousRange.to
    ),
    Order.aggregate([
      {
        $match: {
          businessId: new mongoose.Types.ObjectId(businessId),
          status: { $ne: 'cancelled' },
          paymentStatus: { $in: ['unpaid', 'partially_paid'] },
          createdAt: {
            $lte: new Date(
              Date.now() -
                readOverdueDays() * 24 * 60 * 60 * 1000
            ),
          },
          $expr: {
            $gt: [
              { $subtract: ['$totalAmount', '$amountPaid'] },
              0,
            ],
          },
        },
      },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          totalOutstanding: {
            $sum: { $subtract: ['$totalAmount', '$amountPaid'] },
          },
        },
      },
    ]),
    Order.aggregate([
      {
        $match: {
          businessId: new mongoose.Types.ObjectId(businessId),
          status: { $in: ['pending', 'confirmed'] },
          createdAt: {
            $lte: new Date(Date.now() - 24 * 60 * 60 * 1000),
          },
        },
      },
      { $group: { _id: null, count: { $sum: 1 } } },
    ]),
  ])

  const candidates: RecommendationCandidate[] = []

  // Inventory replenishment recommendations
  for (const item of inventory.reorderSuggestions.slice(0, 10)) {
    const needsOrder = item.suggestedReorderQuantity > 0
    const atRisk =
      item.demandVsStock === 'stockout_risk' ||
      item.demandVsStock === 'stocked_out'

    if (!needsOrder && !atRisk) {
      continue
    }

    const priority: RecommendationPriority =
      item.demandVsStock === 'stocked_out'
        ? 'critical'
        : item.demandVsStock === 'stockout_risk' ||
            item.classification === 'fast_moving'
          ? 'high'
          : 'medium'
    const confidence =
      range.days >= 30 && item.unitsSold >= 3 ? 0.8 : 0.62

    const daysText =
      item.daysOfInventoryRemaining === null
        ? 'no recent sales velocity'
        : `about ${item.daysOfInventoryRemaining} day(s) of stock at current velocity`

    candidates.push({
      type: 'inventory',
      category: 'inventory_replenishment',
      title: `Review replenishment for ${item.name}`,
      description: `${item.name} sold ${item.unitsSold} unit(s) in the reporting period (${item.weeklyVelocity}/week). Current stock is ${item.currentStock} with ${daysText}. A suggested reorder quantity of ${item.suggestedReorderQuantity} unit(s) is estimated for ${item.coverDays} days of cover.`,
      reasoning:
        'This recommendation is based on recorded order quantities, current stock and the calculated sales velocity for the selected period.',
      suggestedAction:
        'Review replenishment requirements and, if appropriate, prepare a stock adjustment request for approval.',
      priority,
      confidence,
      confidenceLabel: confidenceLabelFor(confidence),
      limitations: [
        'Demand is assumed to continue at the recent average velocity.',
        'Supplier lead times are not stored in the system, so reorder quantities are estimates.',
      ],
      evidence: [
        {
          label: 'Units sold in period',
          value: `${item.unitsSold} unit(s)`,
        },
        {
          label: 'Weekly sales velocity',
          value: `${item.weeklyVelocity} unit(s)/week`,
        },
        {
          label: 'Current stock',
          value: `${item.currentStock} unit(s)`,
        },
        {
          label: 'Suggested reorder quantity',
          value: `${item.suggestedReorderQuantity} unit(s)`,
        },
      ],
      relatedProductId: item.productId,
      deduplicationKey: `inventory:replenishment:${item.productId}:${periodBucket}`,
      periodStart: range.from,
      periodEnd: range.to,
    })
  }

  // Slow-moving inventory recommendations
  for (const item of inventory.slowMovingProducts.slice(0, 5)) {
    if (item.currentStock <= 0) {
      continue
    }

    const stockValue = round(item.currentStock * item.purchasePrice)
    const priority: RecommendationPriority =
      item.unitsSold === 0 && item.currentStock >= 10 ? 'medium' : 'low'
    const confidence = item.unitsSold === 0 ? 0.75 : 0.6

    candidates.push({
      type: 'inventory',
      category: 'slow_moving_inventory',
      title: `${item.name} is selling slowly`,
      description: `${item.name} sold ${item.unitsSold} unit(s) in the reporting period with ${item.weeklyVelocity} unit(s)/week velocity, while ${item.currentStock} unit(s) remain in stock.`,
      reasoning:
        'Slow-moving products can tie up working capital and shelf space.',
      suggestedAction:
        'Review pricing, placement or promotional options for this product, and avoid additional purchases until demand improves.',
      priority,
      confidence,
      confidenceLabel: confidenceLabelFor(confidence),
      limitations: [
        'Seasonal demand and planned promotions are not considered in this period comparison.',
      ],
      evidence: [
        {
          label: 'Units sold in period',
          value: `${item.unitsSold} unit(s)`,
        },
        {
          label: 'Current stock',
          value: `${item.currentStock} unit(s)`,
        },
        {
          label: 'Weekly velocity',
          value: `${item.weeklyVelocity} unit(s)/week`,
        },
        ...(stockValue > 0
          ? [{ label: 'Stock value', value: `${stockValue} LKR` }]
          : []),
      ],
      relatedProductId: item.productId,
      deduplicationKey: `inventory:slow:${item.productId}:${periodBucket}`,
      periodStart: range.from,
      periodEnd: range.to,
    })
  }

  // Declining demand per product
  for (const product of sales.decliningProducts
    .filter(
      (item) =>
        (item.previousQuantity ?? 0) >= 2 &&
        (item.changePercent ?? 0) <= -20
    )
    .slice(0, 8)) {
    const priority: RecommendationPriority =
      (product.changePercent ?? 0) <= -50 ? 'high' : 'medium'
    const confidence = 0.72

    candidates.push({
      type: 'sales',
      category: 'declining_demand',
      title: `Declining demand for ${product.productName}`,
      description: `${product.productName} sold ${product.currentQuantity} unit(s) this period compared with ${product.previousQuantity} unit(s) in the previous period (${product.changePercent}% change).`,
      reasoning:
        'Unit demand declined compared with the immediately preceding period of equal length.',
      suggestedAction:
        'Review pricing, product positioning, availability and promotions before committing more stock to this product.',
      priority,
      confidence,
      confidenceLabel: confidenceLabelFor(confidence),
      limitations: [
        'A single period decline may reflect seasonality or one-off orders.',
      ],
      evidence: [
        {
          label: 'Current period units',
          value: `${product.currentQuantity} unit(s)`,
        },
        {
          label: 'Previous period units',
          value: `${product.previousQuantity} unit(s)`,
        },
        {
          label: 'Change',
          value: `${product.changePercent}%`,
        },
      ],
      relatedProductId: product.productId,
      deduplicationKey: `sales:declining:${product.productId}:${periodBucket}`,
      periodStart: range.from,
      periodEnd: range.to,
    })
  }

  // Growing demand opportunity
  for (const product of sales.growingProducts
    .filter(
      (item) =>
        (item.previousQuantity ?? 0) >= 1 &&
        (item.changePercent ?? 0) >= 20
    )
    .slice(0, 5)) {
    const confidence = 0.7

    candidates.push({
      type: 'sales',
      category: 'sales_opportunity',
      title: `Growing demand for ${product.productName}`,
      description: `${product.productName} sold ${product.currentQuantity} unit(s) this period compared with ${product.previousQuantity} unit(s) previously (+${product.changePercent}%).`,
      reasoning:
        'Unit demand increased compared with the previous period of equal length.',
      suggestedAction:
        'Check stock cover for this product and consider featuring it in promotions or bundles.',
      priority: 'low',
      confidence,
      confidenceLabel: confidenceLabelFor(confidence),
      limitations: [
        'Growth may be driven by one-off orders and may not continue.',
      ],
      evidence: [
        {
          label: 'Current period units',
          value: `${product.currentQuantity} unit(s)`,
        },
        {
          label: 'Previous period units',
          value: `${product.previousQuantity} unit(s)`,
        },
        {
          label: 'Change',
          value: `+${product.changePercent}%`,
        },
      ],
      relatedProductId: product.productId,
      deduplicationKey: `sales:growing:${product.productId}:${periodBucket}`,
      periodStart: range.from,
      periodEnd: range.to,
    })
  }

  // Customer repeat purchase opportunity
  if (
    customers.summary.returningCustomers > 0 &&
    customers.summary.repeatPurchaseRate >= 25
  ) {
    const confidence = 0.7
    candidates.push({
      type: 'customer',
      category: 'repeat_purchase_opportunity',
      title: 'Returning customers are a growth opportunity',
      description: `${customers.summary.returningCustomers} customer(s) have placed more than one order, giving a repeat purchase rate of ${customers.summary.repeatPurchaseRate}%.`,
      reasoning:
        'Returning customers indicate existing demand that can be encouraged through bundles or loyalty offers.',
      suggestedAction:
        'Consider bundling complementary products or offering a loyalty benefit to repeat customers.',
      priority: 'low',
      confidence,
      confidenceLabel: confidenceLabelFor(confidence),
      limitations: [
        'Product-level cross-purchase affinity is not calculated; this is a broad repeat-customer signal.',
      ],
      evidence: [
        {
          label: 'Returning customers',
          value: `${customers.summary.returningCustomers}`,
        },
        {
          label: 'Repeat purchase rate',
          value: `${customers.summary.repeatPurchaseRate}%`,
        },
        {
          label: 'Average customer spend',
          value: `${customers.summary.averageCustomerSpend} LKR`,
        },
      ],
      deduplicationKey: `customer:repeat:${periodBucket}`,
      periodStart: range.from,
      periodEnd: range.to,
    })
  }

  // Valuable customers
  if (customers.topCustomers.length > 0) {
    const top = customers.topCustomers[0]
    const confidence = 0.68
    candidates.push({
      type: 'customer',
      category: 'valuable_customers',
      title: 'Protect your highest-value customers',
      description: `${top.name} has the highest recorded customer spend at ${top.totalSpent} LKR across ${top.orderCount} order(s). ${customers.topCustomers.length} customer(s) are included in the top spending group.`,
      reasoning:
        'A small group of customers often contributes a large share of revenue; maintaining relationships helps retention.',
      suggestedAction:
        'Review the top customer list and consider targeted relationship follow-ups.',
      priority: 'low',
      confidence,
      confidenceLabel: confidenceLabelFor(confidence),
      limitations: [
        'Spend is based on recorded payments and may exclude customer purchases recorded under other profiles.',
      ],
      evidence: [
        {
          label: 'Top customer spend',
          value: `${top.totalSpent} LKR`,
        },
        {
          label: 'Top customer orders',
          value: `${top.orderCount}`,
        },
      ],
      relatedCustomerId: top.customerId,
      deduplicationKey: `customer:valuable:${periodBucket}`,
      periodStart: range.from,
      periodEnd: range.to,
    })
  }

  // Inactive customers win-back
  if (customers.inactiveCustomers.length > 0) {
    const inactiveSpend = customers.inactiveCustomers.reduce(
      (sum, customer) => sum + customer.totalSpent,
      0
    )
    const confidence = 0.65
    candidates.push({
      type: 'customer',
      category: 'customer_winback',
      title: 'Follow up with inactive customers',
      description: `${customers.inactiveCustomers.length} previously purchasing customer(s) have not ordered in the last ${customers.settings.inactiveDays} days. Their combined recorded spend is ${round(inactiveSpend)} LKR.`,
      reasoning:
        'Customers without recent purchases may need re-engagement to retain them.',
      suggestedAction:
        'Review inactive customers and consider a follow-up or win-back offer.',
      priority: 'medium',
      confidence,
      confidenceLabel: confidenceLabelFor(confidence),
      limitations: [
        'Inactivity is based on recorded orders and may not reflect off-system purchases.',
      ],
      evidence: [
        {
          label: 'Inactive customers',
          value: `${customers.inactiveCustomers.length}`,
        },
        {
          label: 'Inactive threshold',
          value: `${customers.settings.inactiveDays} days`,
        },
        {
          label: 'Combined historical spend',
          value: `${round(inactiveSpend)} LKR`,
        },
      ],
      deduplicationKey: `customer:winback:${periodBucket}`,
      periodStart: range.from,
      periodEnd: range.to,
    })
  }

  // Outstanding balance risk
  const outstandingIncrease =
    previousOutstanding.outstandingTotal > 0
      ? round(
          ((currentOutstanding.outstandingTotal -
            previousOutstanding.outstandingTotal) /
            previousOutstanding.outstandingTotal) *
            100,
          1
        )
      : null
  const outstandingIncreased =
    currentOutstanding.outstandingTotal > 0 &&
    (previousOutstanding.outstandingTotal === 0 ||
      (outstandingIncrease !== null && outstandingIncrease > 10))

  if (outstandingIncreased) {
    const priority: RecommendationPriority =
      outstandingIncrease !== null && outstandingIncrease >= 25
        ? 'high'
        : currentOutstanding.unpaidOrderCount >= 3
          ? 'high'
          : 'medium'
    const confidence = 0.82
    candidates.push({
      type: 'risk',
      category: 'outstanding_payments',
      title: 'Outstanding customer balances have increased',
      description:
        previousOutstanding.outstandingTotal > 0
          ? `Outstanding balances on orders created this period total ${currentOutstanding.outstandingTotal} LKR, up ${outstandingIncrease}% from ${previousOutstanding.outstandingTotal} LKR in the previous period. ${currentOutstanding.unpaidOrderCount} order(s) have an outstanding balance.`
          : `Outstanding balances on orders created this period total ${currentOutstanding.outstandingTotal} LKR across ${currentOutstanding.unpaidOrderCount} order(s). No comparable outstanding balance was recorded in the previous period.`,
      reasoning:
        'Outstanding balances tie up cash flow and may indicate delayed customer payments.',
      suggestedAction:
        'Review unpaid orders and payment follow-ups.',
      priority,
      confidence,
      confidenceLabel: confidenceLabelFor(confidence),
      limitations: [
        'Outstanding balances are measured on orders created in each period, not a full cash ledger.',
      ],
      evidence: [
        {
          label: 'Current period outstanding',
          value: `${currentOutstanding.outstandingTotal} LKR`,
        },
        {
          label: 'Previous period outstanding',
          value: `${previousOutstanding.outstandingTotal} LKR`,
        },
        {
          label: 'Orders with balance',
          value: `${currentOutstanding.unpaidOrderCount}`,
        },
        ...(outstandingIncrease !== null
          ? [
              {
                label: 'Change',
                value: `${outstandingIncrease}%`,
              },
            ]
          : []),
      ],
      deduplicationKey: `risk:outstanding:${periodBucket}`,
      periodStart: range.from,
      periodEnd: range.to,
    })
  }

  // Overdue payments risk
  const overdueCount = Number(overdueOrders[0]?.count ?? 0)
  const overdueTotal = round(overdueOrders[0]?.totalOutstanding ?? 0)
  if (overdueCount > 0) {
    const confidence = 0.85
    candidates.push({
      type: 'risk',
      category: 'overdue_payments',
      title: `${overdueCount} order(s) have overdue balances`,
      description: `${overdueCount} non-cancelled order(s) older than ${readOverdueDays()} days still have ${overdueTotal} LKR outstanding.`,
      reasoning:
        'Orders with unpaid or partially paid balances past the configured overdue window need payment follow-up.',
      suggestedAction:
        'Review overdue orders and contact customers about outstanding balances.',
      priority: overdueTotal > 0 ? 'high' : 'medium',
      confidence,
      confidenceLabel: confidenceLabelFor(confidence),
      limitations: [
        'Overdue status is based on the configured payment window and recorded balances.',
      ],
      evidence: [
        { label: 'Overdue orders', value: `${overdueCount}` },
        { label: 'Outstanding total', value: `${overdueTotal} LKR` },
        {
          label: 'Overdue window',
          value: `${readOverdueDays()} days`,
        },
      ],
      deduplicationKey: `risk:overdue:${periodBucket}`,
      periodStart: range.from,
      periodEnd: range.to,
    })
  }

  // Stale orders operational bottleneck
  const staleOrderCount = Number(staleOrders[0]?.count ?? 0)
  if (staleOrderCount > 0) {
    const confidence = 0.8
    candidates.push({
      type: 'operations',
      category: 'stale_orders',
      title: `${staleOrderCount} order(s) have been waiting over 24 hours`,
      description: `${staleOrderCount} order(s) are still pending or confirmed more than 24 hours after creation.`,
      reasoning:
        'Orders that remain pending or confirmed can delay fulfilment and payment collection.',
      suggestedAction:
        'Review pending and confirmed orders and complete or update their status.',
      priority: 'medium',
      confidence,
      confidenceLabel: confidenceLabelFor(confidence),
      limitations: [
        'Order processing expectations depend on your business workflow.',
      ],
      evidence: [
        { label: 'Stale orders', value: `${staleOrderCount}` },
        { label: 'Age threshold', value: '24 hours' },
      ],
      deduplicationKey: `operations:stale_orders:${periodBucket}`,
      periodStart: range.from,
      periodEnd: range.to,
    })
  }

  return candidates
}

const upsertCandidate = async (
  businessId: string,
  candidate: RecommendationCandidate
) => {
  return BusinessRecommendation.findOneAndUpdate(
    {
      businessId,
      deduplicationKey: candidate.deduplicationKey,
    },
    {
      $set: {
        type: candidate.type,
        category: candidate.category,
        title: candidate.title,
        description: candidate.description,
        reasoning: candidate.reasoning,
        suggestedAction: candidate.suggestedAction,
        priority: candidate.priority,
        confidence: candidate.confidence,
        confidenceLabel: candidate.confidenceLabel,
        limitations: candidate.limitations,
        evidence: candidate.evidence,
        relatedProductId:
          candidate.relatedProductId &&
          mongoose.isValidObjectId(candidate.relatedProductId)
            ? candidate.relatedProductId
            : null,
        relatedCustomerId:
          candidate.relatedCustomerId &&
          mongoose.isValidObjectId(candidate.relatedCustomerId)
            ? candidate.relatedCustomerId
            : null,
        periodStart: candidate.periodStart,
        periodEnd: candidate.periodEnd,
        generatedAt: new Date(),
      },
      $setOnInsert: {
        businessId,
        deduplicationKey: candidate.deduplicationKey,
        status: 'open',
        source: 'rule_engine',
      },
    },
    {
      upsert: true,
      runValidators: true,
      setDefaultsOnInsert: true,
      returnDocument: 'after',
    }
  )
}

const sortRecommendations = <
  T extends {
    priority: string
    confidence?: number
    generatedAt?: Date
  },
>(
  items: T[]
): T[] =>
  [...items].sort((a, b) => {
    const priorityDiff =
      (PRIORITY_RANK[a.priority] ?? 9) -
      (PRIORITY_RANK[b.priority] ?? 9)
    if (priorityDiff !== 0) {
      return priorityDiff
    }

    return (b.confidence ?? 0) - (a.confidence ?? 0)
  })

export const generateRecommendations = async (
  businessId: string,
  options: DateRangeInput & { userId?: string } = {}
) => {
  const range = resolveAnalyticsRange(options)
  const candidates = await buildCandidates(businessId, {
    from: range.from,
    to: range.to,
  })

  const recommendations = []

  for (const candidate of candidates) {
    const saved = await upsertCandidate(businessId, candidate)
    recommendations.push(saved)
  }

  const sorted = sortRecommendations(recommendations)

  return {
    range: {
      period: range.period,
      from: range.from,
      to: range.to,
      days: range.days,
    },
    count: sorted.length,
    recommendations: sorted,
    generatedAt: new Date(),
  }
}

export const listRecommendations = async (
  businessId: string,
  options: {
    status?: RecommendationStatus
    type?: RecommendationType
    priority?: RecommendationPriority
    limit?: number
  } = {}
) => {
  const filter: Record<string, unknown> = { businessId }

  if (options.status) {
    filter.status = options.status
  }

  if (options.type) {
    filter.type = options.type
  }

  if (options.priority) {
    filter.priority = options.priority
  }

  const limit = Math.min(Math.max(options.limit ?? 50, 1), 100)
  const items = await BusinessRecommendation.find(filter)
    .sort({ generatedAt: -1 })
    .limit(limit)
    .lean()

  return sortRecommendations(items as Array<{
    priority: string
    confidence?: number
    generatedAt?: Date
  }>)
}

export const getRecommendationSummary = async (businessId: string) => {
  const [byStatus, byType, byPriority] = await Promise.all([
    BusinessRecommendation.aggregate([
      { $match: { businessId: new mongoose.Types.ObjectId(businessId) } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    BusinessRecommendation.aggregate([
      { $match: { businessId: new mongoose.Types.ObjectId(businessId) } },
      { $group: { _id: '$type', count: { $sum: 1 } } },
    ]),
    BusinessRecommendation.aggregate([
      { $match: { businessId: new mongoose.Types.ObjectId(businessId) } },
      { $group: { _id: '$priority', count: { $sum: 1 } } },
    ]),
  ])

  return {
    byStatus: Object.fromEntries(
      byStatus.map((row) => [row._id, row.count])
    ),
    byType: Object.fromEntries(
      byType.map((row) => [row._id, row.count])
    ),
    byPriority: Object.fromEntries(
      byPriority.map((row) => [row._id, row.count])
    ),
  }
}

export const reviewRecommendation = async (
  businessId: string,
  recommendationId: string,
  userId: string,
  input: {
    status: 'accepted' | 'rejected' | 'dismissed'
    note?: string
  }
) => {
  if (!mongoose.isValidObjectId(recommendationId)) {
    throw new BadRequestError('Invalid recommendation ID')
  }

  if (!mongoose.isValidObjectId(userId)) {
    throw new BadRequestError('Invalid user ID')
  }

  const recommendation = await BusinessRecommendation.findOneAndUpdate(
    {
      _id: recommendationId,
      businessId,
    },
    {
      $set: {
        status: input.status,
        reviewedBy: userId,
        reviewedAt: new Date(),
        reviewNote: input.note ?? null,
      },
    },
    { returnDocument: 'after', runValidators: true }
  )

  if (!recommendation) {
    throw new NotFoundError('Recommendation not found')
  }

  return recommendation
}

export const getRecommendationById = async (
  businessId: string,
  recommendationId: string
) => {
  if (!mongoose.isValidObjectId(recommendationId)) {
    throw new BadRequestError('Invalid recommendation ID')
  }

  const recommendation = await BusinessRecommendation.findOne({
    _id: recommendationId,
    businessId,
  })

  if (!recommendation) {
    throw new NotFoundError('Recommendation not found')
  }

  return recommendation
}

export { startOfUtcDay }
