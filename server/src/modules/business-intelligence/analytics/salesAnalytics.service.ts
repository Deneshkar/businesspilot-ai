import mongoose from 'mongoose'

import Order from '../../../models/Order'
import Product from '../../../models/Product'
import {
  PAID_AMOUNT_EXPR,
  addDays,
  buildPaymentRevenueStages,
  dayLabel,
  formatDayKey,
  getPaidRevenue,
  getPreviousRange,
  listDays,
  monthLabel,
  percentChange,
  resolveAnalyticsRange,
  round,
  startOfUtcDay,
  type AnalyticsRange,
  type DateRangeInput,
} from './analytics.helpers'

export type SalesTimescale = 'day' | 'week' | 'month'

export interface ProductSalesRow {
  _id: mongoose.Types.ObjectId | string
  productName: string
  sku: string
  quantity: number
  orderValue: number
  paidRevenue: number
  orderCount: number
}

interface OrderDailyRow {
  _id: string
  orders: number
  units: number
}

interface RevenueDailyRow {
  _id: string
  revenue: number
  paymentCount: number
}

const money = (value: number) => round(value ?? 0, 2)

const toObjectId = (businessId: string) =>
  new mongoose.Types.ObjectId(businessId)

const buildOrderDateMatch = (
  businessId: string,
  from: Date,
  to: Date
) => ({
  businessId: toObjectId(businessId),
  status: { $ne: 'cancelled' },
  createdAt: { $gte: from, $lte: to },
})

const getOrderTotals = async (
  businessId: string,
  from: Date,
  to: Date
) => {
  const [result] = await Order.aggregate([
    {
      $match: buildOrderDateMatch(businessId, from, to),
    },
    {
      $unwind: {
        path: '$items',
        preserveNullAndEmptyArrays: true,
      },
    },
    {
      $group: {
        _id: '$_id',
        totalOrderValue: { $first: '$totalAmount' },
        unitsSold: { $sum: { $ifNull: ['$items.quantity', 0] } },
      },
    },
    {
      $group: {
        _id: null,
        orderCount: { $sum: 1 },
        totalOrderValue: { $sum: { $ifNull: ['$totalOrderValue', 0] } },
        unitsSold: { $sum: '$unitsSold' },
      },
    },
  ])

  const paidOrderCount = await Order.countDocuments({
    businessId: toObjectId(businessId),
    status: { $ne: 'cancelled' },
    createdAt: { $gte: from, $lte: to },
    $or: [
      { 'payments.0': { $exists: true } },
      { amountPaid: { $gt: 0 } },
    ],
  })

  return {
    orderCount: result?.orderCount ?? 0,
    totalOrderValue: money(result?.totalOrderValue ?? 0),
    unitsSold: result?.unitsSold ?? 0,
    paidOrderCount,
    paidRevenue: money(await getPaidRevenue(businessId, from, to)),
  }
}

export const getProductSalesRows = async (
  businessId: string,
  from: Date,
  to: Date
): Promise<ProductSalesRow[]> => {
  const rows = await Order.aggregate([
    {
      $match: buildOrderDateMatch(businessId, from, to),
    },
    {
      $addFields: {
        paidAmount: PAID_AMOUNT_EXPR,
      },
    },
    {
      $addFields: {
        paidRatio: {
          $cond: [
            { $gt: ['$totalAmount', 0] },
            { $divide: ['$paidAmount', '$totalAmount'] },
            0,
          ],
        },
      },
    },
    { $unwind: '$items' },
    {
      $addFields: {
        itemPaidRevenue: {
          $multiply: ['$items.subtotal', '$paidRatio'],
        },
      },
    },
    {
      $group: {
        _id: '$items.productId',
        productName: { $first: '$items.productName' },
        sku: { $first: '$items.sku' },
        quantity: { $sum: '$items.quantity' },
        orderValue: { $sum: '$items.subtotal' },
        paidRevenue: { $sum: '$itemPaidRevenue' },
        orderIds: { $addToSet: '$_id' },
      },
    },
    {
      $project: {
        productName: 1,
        sku: 1,
        quantity: 1,
        orderValue: 1,
        paidRevenue: 1,
        orderCount: { $size: '$orderIds' },
      },
    },
  ])

  return rows.map((row) => ({
    _id: row._id,
    productName: row.productName ?? 'Unknown product',
    sku: row.sku ?? '',
    quantity: Number(row.quantity ?? 0),
    orderValue: money(row.orderValue ?? 0),
    paidRevenue: money(row.paidRevenue ?? 0),
    orderCount: Number(row.orderCount ?? 0),
  }))
}

const buildDailySeries = async (
  businessId: string,
  range: AnalyticsRange
) => {
  const [orderDaily, revenueDaily] = await Promise.all([
    Order.aggregate([
      {
        $match: buildOrderDateMatch(businessId, range.from, range.to),
      },
      {
        $unwind: {
          path: '$items',
          preserveNullAndEmptyArrays: true,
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
          orderIds: { $addToSet: '$_id' },
          units: { $sum: { $ifNull: ['$items.quantity', 0] } },
        },
      },
      {
        $project: {
          orders: { $size: '$orderIds' },
          units: 1,
        },
      },
    ]),
    Order.aggregate([
      ...buildPaymentRevenueStages(businessId, range.from, range.to),
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$effectivePaidAt',
              timezone: 'UTC',
            },
          },
          revenue: { $sum: '$effectiveAmount' },
          paymentCount: { $sum: 1 },
        },
      },
    ]),
  ])

  const orderMap = new Map<string, OrderDailyRow>(
    orderDaily.map((row) => [row._id, row as OrderDailyRow])
  )
  const revenueMap = new Map<string, RevenueDailyRow>(
    revenueDaily.map((row) => [row._id, row as RevenueDailyRow])
  )

  return listDays(range.from, range.to).map((dayKey) => {
    const orderRow = orderMap.get(dayKey)
    const revenueRow = revenueMap.get(dayKey)

    return {
      date: dayKey,
      label: dayLabel(dayKey),
      revenue: money(revenueRow?.revenue ?? 0),
      paymentCount: Number(revenueRow?.paymentCount ?? 0),
      orders: Number(orderRow?.orders ?? 0),
      units: Number(orderRow?.units ?? 0),
    }
  })
}

const mondayOfDayKey = (dayKey: string): string => {
  const [year, month, day] = dayKey.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  const dayOfWeek = date.getUTCDay()
  const offset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek
  return formatDayKey(addDays(date, offset))
}

const rollupSeries = (
  daily: Array<{
    date: string
    label: string
    revenue: number
    paymentCount: number
    orders: number
    units: number
  }>
) => {
  const weeklyMap = new Map<
    string,
    { revenue: number; orders: number; units: number }
  >()
  const monthlyMap = new Map<
    string,
    { revenue: number; orders: number; units: number }
  >()

  for (const point of daily) {
    const weekKey = mondayOfDayKey(point.date)
    const monthKey = point.date.slice(0, 7)

    const week = weeklyMap.get(weekKey) ?? {
      revenue: 0,
      orders: 0,
      units: 0,
    }
    week.revenue += point.revenue
    week.orders += point.orders
    week.units += point.units
    weeklyMap.set(weekKey, week)

    const month = monthlyMap.get(monthKey) ?? {
      revenue: 0,
      orders: 0,
      units: 0,
    }
    month.revenue += point.revenue
    month.orders += point.orders
    month.units += point.units
    monthlyMap.set(monthKey, month)
  }

  const weekly = [...weeklyMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([weekKey, value]) => ({
      week: weekKey,
      label: `Week of ${dayLabel(weekKey)}`,
      revenue: money(value.revenue),
      orders: value.orders,
      units: value.units,
    }))

  const monthly = [...monthlyMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, value]) => ({
      month: monthKey,
      label: monthLabel(monthKey),
      revenue: money(value.revenue),
      orders: value.orders,
      units: value.units,
    }))

  return { weekly, monthly }
}

const getBusiestPeriods = async (
  businessId: string,
  range: AnalyticsRange
) => {
  const rows = await Order.aggregate([
    {
      $match: buildOrderDateMatch(businessId, range.from, range.to),
    },
    {
      $addFields: {
        paidAmount: PAID_AMOUNT_EXPR,
      },
    },
    {
      $facet: {
        days: [
          {
            $group: {
              _id: { $dayOfWeek: '$createdAt' },
              orders: { $sum: 1 },
              revenue: { $sum: '$paidAmount' },
            },
          },
        ],
        hours: [
          {
            $group: {
              _id: { $hour: '$createdAt' },
              orders: { $sum: 1 },
              revenue: { $sum: '$paidAmount' },
            },
          },
        ],
      },
    },
  ])

  const dayNames = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ]

  const days = (rows[0]?.days ?? [])
    .map((row: { _id: number; orders: number; revenue: number }) => ({
      dayOfWeek: row._id,
      dayName: dayNames[(row._id ?? 1) - 1] ?? String(row._id),
      orders: Number(row.orders ?? 0),
      revenue: money(row.revenue ?? 0),
    }))
    .sort(
      (a: { orders: number }, b: { orders: number }) => b.orders - a.orders
    )

  const hours = (rows[0]?.hours ?? [])
    .map((row: { _id: number; orders: number; revenue: number }) => ({
      hour: row._id,
      label: `${String(row._id).padStart(2, '0')}:00`,
      orders: Number(row.orders ?? 0),
      revenue: money(row.revenue ?? 0),
    }))
    .sort(
      (a: { orders: number }, b: { orders: number }) => b.orders - a.orders
    )

  return {
    busiestDays: days.slice(0, 7),
    busiestHours: hours.slice(0, 8),
  }
}

const buildProductTrends = (
  currentRows: ProductSalesRow[],
  previousRows: ProductSalesRow[]
) => {
  const currentMap = new Map(
    currentRows.map((row) => [String(row._id), row])
  )
  const previousMap = new Map(
    previousRows.map((row) => [String(row._id), row])
  )
  const ids = new Set([...currentMap.keys(), ...previousMap.keys()])

  return [...ids]
    .map((id) => {
      const current = currentMap.get(id)
      const previous = previousMap.get(id)
      const currentQuantity = current?.quantity ?? 0
      const previousQuantity = previous?.quantity ?? 0
      const changePercent = percentChange(currentQuantity, previousQuantity)

      let trend: 'growing' | 'declining' | 'stable' | 'new' = 'stable'

      if (previousQuantity === 0 && currentQuantity > 0) {
        trend = 'new'
      } else if (
        changePercent !== null &&
        changePercent >= 10
      ) {
        trend = 'growing'
      } else if (
        changePercent !== null &&
        changePercent <= -10
      ) {
        trend = 'declining'
      }

      return {
        productId: id,
        productName: current?.productName ?? previous?.productName ?? '',
        sku: current?.sku ?? previous?.sku ?? '',
        currentQuantity,
        previousQuantity,
        changePercent,
        trend,
        currentPaidRevenue: current?.paidRevenue ?? 0,
        previousPaidRevenue: previous?.paidRevenue ?? 0,
      }
    })
    .sort((a, b) => Math.abs(b.changePercent ?? 0) - Math.abs(a.changePercent ?? 0))
}

const buildSlowMovingProducts = async (
  businessId: string,
  currentRows: ProductSalesRow[],
  range: AnalyticsRange
) => {
  const products = await Product.find({
    businessId,
    isActive: true,
  })
    .select('name sku category quantity sellingPrice lowStockThreshold')
    .lean()

  const soldMap = new Map(
    currentRows.map((row) => [String(row._id), row])
  )
  const weeks = Math.max(range.days / 7, 1)

  return products
    .map((product) => {
      const sales = soldMap.get(String(product._id))
      const unitsSold = sales?.quantity ?? 0
      const weeklyVelocity = round(unitsSold / weeks, 2)

      return {
        productId: String(product._id),
        name: product.name,
        sku: product.sku,
        category: product.category,
        currentStock: product.quantity,
        lowStockThreshold: product.lowStockThreshold,
        unitsSold,
        weeklyVelocity,
        revenue: sales?.paidRevenue ?? 0,
      }
    })
    .filter(
      (product) =>
        product.unitsSold === 0 ||
        (product.currentStock > 0 && product.weeklyVelocity < 1)
    )
    .sort((a, b) => {
      if (a.unitsSold !== b.unitsSold) {
        return a.unitsSold - b.unitsSold
      }
      return b.currentStock - a.currentStock
    })
    .slice(0, 20)
}

export const getSalesAnalytics = async (
  businessId: string,
  options: DateRangeInput = {}
) => {
  const range = resolveAnalyticsRange(options)
  const previousRange = getPreviousRange(range)

  const [
    currentTotals,
    previousTotals,
    currentProducts,
    previousProducts,
    dailySeries,
    busiestPeriods,
  ] = await Promise.all([
    getOrderTotals(businessId, range.from, range.to),
    getOrderTotals(
      businessId,
      previousRange.from,
      previousRange.to
    ),
    getProductSalesRows(businessId, range.from, range.to),
    getProductSalesRows(
      businessId,
      previousRange.from,
      previousRange.to
    ),
    buildDailySeries(businessId, range),
    getBusiestPeriods(businessId, range),
  ])

  const slowMoving = await buildSlowMovingProducts(
    businessId,
    currentProducts,
    range
  )

  const topByQuantity = [...currentProducts]
    .sort((a, b) => b.quantity - a.quantity || b.paidRevenue - a.paidRevenue)
    .slice(0, 10)

  const topByRevenue = [...currentProducts]
    .sort((a, b) => b.paidRevenue - a.paidRevenue || b.quantity - a.quantity)
    .slice(0, 10)

  const productTrends = buildProductTrends(
    currentProducts,
    previousProducts
  )

  const averageOrderValue =
    currentTotals.orderCount > 0
      ? money(currentTotals.totalOrderValue / currentTotals.orderCount)
      : 0

  const previousAverageOrderValue =
    previousTotals.orderCount > 0
      ? money(previousTotals.totalOrderValue / previousTotals.orderCount)
      : 0

  const revenueChangePercent = percentChange(
    currentTotals.paidRevenue,
    previousTotals.paidRevenue
  )
  const orderChangePercent = percentChange(
    currentTotals.orderCount,
    previousTotals.orderCount
  )
  const unitsChangePercent = percentChange(
    currentTotals.unitsSold,
    previousTotals.unitsSold
  )
  const aovChangePercent = percentChange(
    averageOrderValue,
    previousAverageOrderValue
  )

  const { weekly, monthly } = rollupSeries(dailySeries)

  const topProduct = topByQuantity[0]
  const decliningProducts = productTrends.filter(
    (product) => product.trend === 'declining'
  )
  const growingProducts = productTrends.filter(
    (product) => product.trend === 'growing'
  )
  const busiestDay = busiestPeriods.busiestDays[0]
  const busiestHour = busiestPeriods.busiestHours[0]

  const narrativeLines = [
    `Paid revenue collected during the period was ${currentTotals.paidRevenue} LKR. ${currentTotals.orderCount} non-cancelled order(s) were placed, including ${currentTotals.paidOrderCount} order(s) with recorded payments.`,
    revenueChangePercent === null
      ? 'No previous-period revenue was recorded for comparison.'
      : `Paid revenue changed by ${revenueChangePercent}% compared with the previous period.`,
    topProduct
      ? `The top-selling product by quantity was ${topProduct.productName} (${topProduct.quantity} unit(s)).`
      : 'No product sales were recorded in this period.',
    decliningProducts.length > 0
      ? `Products with declining unit demand include: ${decliningProducts
          .slice(0, 5)
          .map(
            (product) =>
              `${product.productName} (${product.changePercent}%)`
          )
          .join(', ')}.`
      : 'No products showed a significant decline compared with the previous period.',
    growingProducts.length > 0
      ? `Products showing growth include: ${growingProducts
          .slice(0, 5)
          .map(
            (product) =>
              `${product.productName} (+${product.changePercent}%)`
          )
          .join(', ')}.`
      : null,
    slowMoving.length > 0
      ? `${slowMoving.length} product(s) are slow-moving or had no recorded sales in this period.`
      : null,
    busiestDay
      ? `The busiest sales day was ${busiestDay.dayName} (${busiestDay.orders} order(s)).`
      : null,
    busiestHour
      ? `The busiest hour was ${busiestHour.label} (${busiestHour.orders} order(s)).`
      : null,
  ].filter(Boolean)

  return {
    currency: 'LKR',
    range: {
      period: range.period,
      from: range.from,
      to: range.to,
      days: range.days,
      previousFrom: previousRange.from,
      previousTo: previousRange.to,
    },
    summary: {
      paidRevenue: currentTotals.paidRevenue,
      totalRevenue: currentTotals.paidRevenue,
      orderVolume: currentTotals.orderCount,
      paidOrderCount: currentTotals.paidOrderCount,
      unitsSold: currentTotals.unitsSold,
      averageOrderValue,
    },
    comparison: {
      previousPaidRevenue: previousTotals.paidRevenue,
      previousOrderVolume: previousTotals.orderCount,
      previousUnitsSold: previousTotals.unitsSold,
      previousAverageOrderValue,
      revenueChangePercent,
      orderChangePercent,
      unitsChangePercent,
      averageOrderValueChangePercent: aovChangePercent,
    },
    series: {
      daily: dailySeries,
      weekly,
      monthly,
    },
    topProducts: topByQuantity,
    topByRevenue,
    slowMovingProducts: slowMoving,
    productTrends,
    growingProducts,
    decliningProducts,
    busiestPeriods,
    narrative: narrativeLines.join(' '),
    summaryText: narrativeLines.join(' '),
    methodology: {
      revenueBasis:
        'Paid revenue is calculated from actual recorded payments on non-cancelled orders, falling back to amountPaid only when payment detail is unavailable.',
      productRevenueBasis:
        'Product revenue allocates recorded paid amounts across order items proportionally to item subtotal.',
      comparisons:
        'The previous period covers an equally sized window immediately before the current period.',
      averageOrderValue:
        'Average order value is the total value of non-cancelled orders created in the reporting period divided by the number of those orders.',
    },
    generatedAt: new Date(),
  }
}

export const getTopProducts = async (
  businessId: string,
  options: DateRangeInput & { limit?: number } = {}
) => {
  const range = resolveAnalyticsRange(options)
  const rows = await getProductSalesRows(businessId, range.from, range.to)
  const limit = Math.min(Math.max(options.limit ?? 5, 1), 50)

  return {
    range,
    topByQuantity: [...rows]
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, limit),
    topByRevenue: [...rows]
      .sort((a, b) => b.paidRevenue - a.paidRevenue)
      .slice(0, limit),
  }
}

export const getSlowMovingProducts = async (
  businessId: string,
  options: DateRangeInput = {}
) => {
  const range = resolveAnalyticsRange(options)
  const rows = await getProductSalesRows(businessId, range.from, range.to)
  return buildSlowMovingProducts(businessId, rows, range)
}

export const getSalesSummaryText = async (
  businessId: string,
  options: DateRangeInput = {}
): Promise<string> => {
  const analytics = await getSalesAnalytics(businessId, options)
  return analytics.narrative
}

export { startOfUtcDay }
