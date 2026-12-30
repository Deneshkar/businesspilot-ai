import mongoose from 'mongoose'

import Customer from '../../../models/Customer'
import Order from '../../../models/Order'
import { PAID_AMOUNT_EXPR } from './analytics.helpers'
import { round } from './analytics.helpers'

export interface CustomerInsightsOptions {
  includeContact?: boolean
  inactiveDays?: number
  now?: Date
}

interface CustomerOrderAggregate {
  _id: mongoose.Types.ObjectId | string
  orderCount: number
  paidOrderCount: number
  totalSpent: number
  firstPurchaseAt: Date
  lastPurchaseAt: Date
  orderDates: Date[]
}

const readInactiveDays = (): number => {
  const raw = process.env.INACTIVE_CUSTOMER_DAYS
  const value = raw ? Number(raw) : Number.NaN
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 90
}

const scoreByRank = (
  value: number,
  allValues: number[],
  higherIsBetter: boolean
): number => {
  if (allValues.length === 0) {
    return 3
  }

  const sorted = [...allValues].sort((a, b) => a - b)
  if (sorted[0] === sorted[sorted.length - 1]) {
    return 3
  }

  const lessOrEqual = sorted.filter((entry) => entry <= value).length
  const percentile = Math.max(
    0.01,
    Math.min(0.99, (lessOrEqual - 0.5) / sorted.length)
  )
  const score = Math.max(1, Math.min(5, Math.ceil(percentile * 5)))
  return higherIsBetter ? score : 6 - score
}

export const getRfmSegment = (
  recencyScore: number,
  frequencyScore: number,
  monetaryScore: number
): string => {
  if (frequencyScore <= 0) {
    return 'Never Purchased'
  }

  if (
    recencyScore >= 4 &&
    frequencyScore >= 4 &&
    monetaryScore >= 4
  ) {
    return 'Champions'
  }

  if (recencyScore >= 3 && frequencyScore >= 4) {
    return 'Loyal Customers'
  }

  if (recencyScore >= 4 && frequencyScore >= 2) {
    return 'Potential Loyalists'
  }

  if (recencyScore >= 4 && frequencyScore <= 1) {
    return 'New Customers'
  }

  if (
    recencyScore <= 2 &&
    frequencyScore >= 4 &&
    monetaryScore >= 4
  ) {
    return "Can't Lose Them"
  }

  if (recencyScore <= 2 && frequencyScore >= 3) {
    return 'At Risk'
  }

  if (recencyScore <= 2 && frequencyScore >= 2) {
    return 'Hibernating'
  }

  if (recencyScore <= 2 && frequencyScore <= 1) {
    return 'Lost'
  }

  return 'Occasional Customers'
}

const averageDaysBetweenOrders = (dates: Date[]): number | null => {
  if (dates.length < 2) {
    return null
  }

  const sorted = [...dates]
    .map((date) => new Date(date).getTime())
    .sort((a, b) => a - b)

  let totalGapDays = 0
  for (let index = 1; index < sorted.length; index += 1) {
    totalGapDays += (sorted[index] - sorted[index - 1]) / (24 * 60 * 60 * 1000)
  }

  return round(totalGapDays / (sorted.length - 1), 1)
}

export const getCustomerInsights = async (
  businessId: string,
  options: CustomerInsightsOptions = {}
) => {
  const includeContact = options.includeContact === true
  const now = options.now ?? new Date()
  const inactiveDays = options.inactiveDays ?? readInactiveDays()
  const inactiveCutoff = new Date(
    now.getTime() - inactiveDays * 24 * 60 * 60 * 1000
  )

  const [customers, orderAggregates] = await Promise.all([
    Customer.find({ businessId })
      .select(
        includeContact
          ? 'name email phone isActive createdAt'
          : 'name isActive createdAt'
      )
      .sort({ createdAt: -1 })
      .lean(),
    Order.aggregate([
      {
        $match: {
          businessId: new mongoose.Types.ObjectId(businessId),
          status: { $ne: 'cancelled' },
        },
      },
      {
        $addFields: {
          paidAmount: PAID_AMOUNT_EXPR,
        },
      },
      {
        $group: {
          _id: '$customerId',
          orderCount: { $sum: 1 },
          paidOrderCount: {
            $sum: { $cond: [{ $gt: ['$paidAmount', 0] }, 1, 0] },
          },
          totalSpent: { $sum: '$paidAmount' },
          firstPurchaseAt: { $min: '$createdAt' },
          lastPurchaseAt: { $max: '$createdAt' },
          orderDates: { $push: '$createdAt' },
        },
      },
    ]),
  ])

  const orderMap = new Map(
    orderAggregates.map((row) => [
      String(row._id),
      row as CustomerOrderAggregate,
    ])
  )

  const baseRows = customers.map((customer) => {
    const orders = orderMap.get(String(customer._id))
    const orderDates = (orders?.orderDates ?? [])
      .map((date) => new Date(date))
      .filter((date) => !Number.isNaN(date.getTime()))
    const orderCount = Number(orders?.orderCount ?? 0)
    const totalSpent = round(Number(orders?.totalSpent ?? 0))
    const lastPurchaseAt = orders?.lastPurchaseAt
      ? new Date(orders.lastPurchaseAt)
      : null
    const firstPurchaseAt = orders?.firstPurchaseAt
      ? new Date(orders.firstPurchaseAt)
      : null
    const daysSinceLastPurchase = lastPurchaseAt
      ? Math.max(
          0,
          Math.floor(
            (now.getTime() - lastPurchaseAt.getTime()) /
              (24 * 60 * 60 * 1000)
          )
        )
      : null
    const paidOrderCount = Number(orders?.paidOrderCount ?? 0)

    return {
      customerId: String(customer._id),
      name: customer.name,
      ...(includeContact
        ? {
            email: (customer as { email?: string }).email ?? null,
            phone: (customer as { phone?: string }).phone ?? null,
          }
        : {}),
      isActive: customer.isActive !== false,
      orderCount,
      paidOrderCount,
      totalSpent,
      firstPurchaseAt,
      lastPurchaseAt,
      daysSinceLastPurchase,
      averageOrderValue:
        orderCount > 0 ? round(totalSpent / orderCount) : 0,
      averagePaidOrderValue:
        paidOrderCount > 0 ? round(totalSpent / paidOrderCount) : 0,
      averageDaysBetweenOrders: averageDaysBetweenOrders(orderDates),
      isReturning: orderCount > 1,
      isInactive:
        orderCount > 0 && lastPurchaseAt !== null
          ? lastPurchaseAt < inactiveCutoff
          : false,
      repeatPurchaseCount: Math.max(orderCount - 1, 0),
    }
  })

  const purchasingRows = baseRows.filter((row) => row.orderCount > 0)
  const recencyValues = purchasingRows.map(
    (row) => row.daysSinceLastPurchase ?? 9999
  )
  const frequencyValues = purchasingRows.map((row) => row.orderCount)
  const monetaryValues = purchasingRows.map((row) => row.totalSpent)

  const scoredRows = baseRows.map((row) => {
    const hasOrders = row.orderCount > 0
    const recencyScore = hasOrders
      ? scoreByRank(row.daysSinceLastPurchase ?? 9999, recencyValues, false)
      : 0
    const frequencyScore = hasOrders
      ? scoreByRank(row.orderCount, frequencyValues, true)
      : 0
    const monetaryScore = hasOrders
      ? scoreByRank(row.totalSpent, monetaryValues, true)
      : 0
    const segment = getRfmSegment(
      recencyScore,
      frequencyScore,
      monetaryScore
    )

    return {
      ...row,
      recencyScore,
      frequencyScore,
      monetaryScore,
      rfmScore: `${recencyScore}${frequencyScore}${monetaryScore}`,
      segment,
    }
  })

  scoredRows.sort((a, b) => b.totalSpent - a.totalSpent)

  const purchasingCount = purchasingRows.length
  const returningCount = purchasingRows.filter(
    (row) => row.orderCount > 1
  ).length
  const inactiveCustomers = scoredRows
    .filter((row) => row.isInactive)
    .sort((a, b) => b.totalSpent - a.totalSpent)
  const neverPurchasedCustomers = scoredRows.filter(
    (row) => row.orderCount === 0
  )
  const unionTotalSpent = purchasingRows.reduce(
    (sum, row) => sum + row.totalSpent,
    0
  )

  const totalOrders = purchasingRows.reduce(
    (sum, row) => sum + row.orderCount,
    0
  )
  const averageDaysBetweenOrdersValues = purchasingRows
    .map((row) => row.averageDaysBetweenOrders)
    .filter((value): value is number => value !== null)
  const averageDaysBetweenOrdersOverall =
    averageDaysBetweenOrdersValues.length > 0
      ? round(
          averageDaysBetweenOrdersValues.reduce(
            (sum, value) => sum + value,
            0
          ) / averageDaysBetweenOrdersValues.length,
          1
        )
      : null

  const segmentCounts = new Map<
    string,
    { segment: string; customerCount: number; totalSpent: number }
  >()

  for (const row of scoredRows) {
    const current = segmentCounts.get(row.segment) ?? {
      segment: row.segment,
      customerCount: 0,
      totalSpent: 0,
    }
    current.customerCount += 1
    current.totalSpent = round(current.totalSpent + row.totalSpent)
    segmentCounts.set(row.segment, current)
  }

  const frequencyDistribution = new Map<number, number>()
  for (const row of purchasingRows) {
    const bucket =
      row.orderCount >= 10
        ? 10
        : row.orderCount >= 5
          ? 5
          : row.orderCount
    frequencyDistribution.set(
      bucket,
      (frequencyDistribution.get(bucket) ?? 0) + 1
    )
  }

  const repeatPurchaseRate =
    purchasingCount > 0
      ? round((returningCount / purchasingCount) * 100, 1)
      : 0

  const summary = {
    totalCustomers: baseRows.length,
    customersWithPurchases: purchasingCount,
    returningCustomers: returningCount,
    oneTimeCustomers: purchasingCount - returningCount,
    repeatPurchaseRate,
    averageCustomerSpend:
      purchasingCount > 0
        ? round(unionTotalSpent / purchasingCount)
        : 0,
    averageOrdersPerCustomer:
      purchasingCount > 0
        ? round(totalOrders / purchasingCount, 2)
        : 0,
    averageDaysBetweenOrders: averageDaysBetweenOrdersOverall,
    inactiveCustomers: inactiveCustomers.length,
    neverPurchasedCustomers: neverPurchasedCustomers.length,
    inactiveDays,
  }

  const topCustomers = scoredRows
    .filter((row) => row.orderCount > 0)
    .slice(0, 10)
  const mostFrequentCustomers = [...scoredRows]
    .filter((row) => row.orderCount > 1)
    .sort(
      (a, b) =>
        b.orderCount - a.orderCount || b.totalSpent - a.totalSpent
    )
    .slice(0, 10)

  const narrativeLines = [
    `${purchasingCount} of ${baseRows.length} customer(s) have recorded non-cancelled orders.`,
    `The repeat purchase rate is ${repeatPurchaseRate}% (${returningCount} returning customer(s)).`,
    purchasingCount > 0
      ? `Average customer spend is ${summary.averageCustomerSpend} LKR across ${summary.averageOrdersPerCustomer} order(s) per purchasing customer.`
      : 'No customer spending has been recorded yet.',
    inactiveCustomers.length > 0
      ? `${inactiveCustomers.length} customer(s) have not purchased in the last ${inactiveDays} days.`
      : `No previously purchasing customer is inactive beyond ${inactiveDays} days.`,
    topCustomers[0]
      ? `The highest total spend is ${topCustomers[0].name} at ${topCustomers[0].totalSpent} LKR.`
      : null,
  ].filter(Boolean)

  return {
    currency: 'LKR',
    settings: {
      inactiveDays,
      contactDetailsIncluded: includeContact,
    },
    summary,
    customers: scoredRows,
    topCustomers,
    mostFrequentCustomers,
    inactiveCustomers,
    neverPurchasedCustomers,
    segmentSummary: [...segmentCounts.values()].sort(
      (a, b) => b.totalSpent - a.totalSpent
    ),
    repeatPurchasePatterns: {
      repeatCustomers: returningCount,
      oneTimeCustomers: purchasingCount - returningCount,
      repeatPurchaseRate,
      averageOrdersPerCustomer: summary.averageOrdersPerCustomer,
      averageDaysBetweenOrders: averageDaysBetweenOrdersOverall,
      frequencyDistribution: [...frequencyDistribution.entries()]
        .sort(([a], [b]) => a - b)
        .map(([ordersBucket, customerCount]) => ({
          ordersBucket,
          customerCount,
        })),
    },
    narrative: narrativeLines.join(' '),
    summaryText: narrativeLines.join(' '),
    methodology: {
      revenueBasis:
        'Customer spending uses recorded payments on non-cancelled orders, falling back to amountPaid only when payment detail is unavailable.',
      rfm:
        'Recency, frequency and monetary scores are ranked from 1 to 5 relative to the purchasing customers of this business.',
      inactivity:
        `A purchasing customer is marked inactive when their last order is older than ${inactiveDays} days.`,
      limitations:
        'Customer contact details are only included when the requesting employee also has permission to view customer contact information.',
    },
    generatedAt: new Date(),
  }
}

export const getInactiveCustomers = async (
  businessId: string,
  options: Omit<CustomerInsightsOptions, 'inactiveDays'> & {
    inactiveDays?: number
  } = {}
) => {
  const insights = await getCustomerInsights(businessId, options)
  return {
    inactiveDays: insights.settings.inactiveDays,
    customers: insights.inactiveCustomers,
  }
}
