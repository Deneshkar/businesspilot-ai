import mongoose from 'mongoose'

import Product from '../../../models/Product'
import StockMovement from '../../../models/StockMovement'
import {
  getPreviousRange,
  percentChange,
  resolveAnalyticsRange,
  round,
  type DateRangeInput,
} from './analytics.helpers'
import { getProductSalesRows } from './salesAnalytics.service'

export type InventoryClassification =
  | 'fast_moving'
  | 'steady'
  | 'slow_moving'

export type DemandStockStatus =
  | 'stocked_out'
  | 'stockout_risk'
  | 'balanced'
  | 'overstocked'
  | 'no_recent_demand'

interface MovementAggregateRow {
  _id: mongoose.Types.ObjectId | string
  movementCount: number
  stockoutEvents: number
  netChange: number
  additions: number
  deductions: number
  adjustments: number
}

const readNumber = (
  name: string,
  fallback: number
): number => {
  const raw = process.env[name]
  const value = raw ? Number(raw) : Number.NaN
  return Number.isFinite(value) && value > 0 ? value : fallback
}

export const getReorderSettings = () => ({
  coverDays: readNumber('REORDER_COVER_DAYS', 30),
  safetyFactor: readNumber('REORDER_SAFETY_FACTOR', 1.2),
})

const getMovementAggregates = async (
  businessId: string,
  from: Date,
  to: Date
): Promise<Map<string, MovementAggregateRow>> => {
  const rows = await StockMovement.aggregate([
    {
      $match: {
        businessId: new mongoose.Types.ObjectId(businessId),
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
        additions: {
          $sum: { $cond: [{ $eq: ['$type', 'addition'] }, 1, 0] },
        },
        deductions: {
          $sum: { $cond: [{ $eq: ['$type', 'deduction'] }, 1, 0] },
        },
        adjustments: {
          $sum: { $cond: [{ $eq: ['$type', 'adjustment'] }, 1, 0] },
        },
      },
    },
  ])

  return new Map(rows.map((row) => [String(row._id), row as MovementAggregateRow]))
}

export const analyzeProductInventory = (input: {
  product: {
    _id: unknown
    name: string
    sku: string
    category: string
    quantity: number
    lowStockThreshold: number
    sellingPrice: number
    purchasePrice: number
  }
  unitsSold: number
  revenue: number
  days: number
  netStockChange: number
  stockoutEvents: number
  coverDays: number
  safetyFactor: number
}) => {
  const {
    product,
    unitsSold,
    revenue,
    days,
    netStockChange,
    stockoutEvents,
    coverDays,
    safetyFactor,
  } = input

  const safeDays = Math.max(days, 1)
  const dailyVelocity = unitsSold / safeDays
  const weeklyVelocity = dailyVelocity * 7
  const monthlyVelocity = dailyVelocity * 30

  const estimatedStartingStock = Math.max(
    0,
    product.quantity - netStockChange
  )
  const averageInventory =
    (estimatedStartingStock + product.quantity) / 2

  const turnoverRatio =
    averageInventory > 0 ? unitsSold / averageInventory : null

  const daysOfInventoryRemaining =
    dailyVelocity > 0
      ? round(product.quantity / dailyVelocity, 1)
      : null

  const weeksOfInventoryRemaining =
    weeklyVelocity > 0
      ? round(product.quantity / weeklyVelocity, 1)
      : null

  let classification: InventoryClassification = 'steady'

  if (unitsSold === 0 || weeklyVelocity <= 0.5) {
    classification = 'slow_moving'
  } else if (weeklyVelocity >= 7) {
    classification = 'fast_moving'
  }

  let demandVsStock: DemandStockStatus = 'balanced'

  if (product.quantity <= 0) {
    demandVsStock = 'stocked_out'
  } else if (unitsSold === 0) {
    demandVsStock = 'no_recent_demand'
  } else if (
    daysOfInventoryRemaining !== null &&
    daysOfInventoryRemaining <= 14
  ) {
    demandVsStock = 'stockout_risk'
  } else if (
    daysOfInventoryRemaining !== null &&
    daysOfInventoryRemaining > 90
  ) {
    demandVsStock = 'overstocked'
  }

  const suggestedStockTarget = Math.ceil(
    dailyVelocity * coverDays * safetyFactor
  )
  const suggestedReorderQuantity = Math.max(
    0,
    suggestedStockTarget - product.quantity
  )

  return {
    productId: String(product._id),
    name: product.name,
    sku: product.sku,
    category: product.category,
    currentStock: product.quantity,
    lowStockThreshold: product.lowStockThreshold,
    sellingPrice: product.sellingPrice,
    purchasePrice: product.purchasePrice,
    unitsSold,
    revenue: round(revenue),
    dailyVelocity: round(dailyVelocity, 3),
    weeklyVelocity: round(weeklyVelocity, 2),
    monthlyVelocity: round(monthlyVelocity, 2),
    averageInventory: round(averageInventory, 2),
    turnoverRatio:
      turnoverRatio === null ? null : round(turnoverRatio, 2),
    stockoutEvents,
    daysOfInventoryRemaining,
    weeksOfInventoryRemaining,
    suggestedStockTarget,
    suggestedReorderQuantity,
    classification,
    demandVsStock,
    coverDays,
    safetyFactor,
  }
}

export type InventoryProductAnalysis = ReturnType<
  typeof analyzeProductInventory
>

export const getInventoryIntelligence = async (
  businessId: string,
  options: DateRangeInput & { page?: number; pageSize?: number } = {}
) => {
  const range = resolveAnalyticsRange(options)
  const previousRange = getPreviousRange(range)
  const { coverDays, safetyFactor } = getReorderSettings()

  const [
    products,
    currentSales,
    previousSales,
    movements,
  ] = await Promise.all([
    Product.find({ businessId, isActive: true })
      .select(
        'name sku category quantity lowStockThreshold sellingPrice purchasePrice'
      )
      .lean(),
    getProductSalesRows(businessId, range.from, range.to),
    getProductSalesRows(
      businessId,
      previousRange.from,
      previousRange.to
    ),
    getMovementAggregates(businessId, range.from, range.to),
  ])

  const currentMap = new Map(
    currentSales.map((row) => [String(row._id), row])
  )
  const previousMap = new Map(
    previousSales.map((row) => [String(row._id), row])
  )

  const analyses: InventoryProductAnalysis[] = products.map((product) => {
    const id = String(product._id)
    const sales = currentMap.get(id)
    const movement = movements.get(id)

    return analyzeProductInventory({
      product,
      unitsSold: sales?.quantity ?? 0,
      revenue: sales?.paidRevenue ?? 0,
      days: range.days,
      netStockChange: movement?.netChange ?? 0,
      stockoutEvents: movement?.stockoutEvents ?? 0,
      coverDays,
      safetyFactor,
    })
  })

  const sortedByAttention = [...analyses].sort((a, b) => {
    const urgency: Record<DemandStockStatus, number> = {
      stocked_out: 0,
      stockout_risk: 1,
      overstocked: 2,
      balanced: 3,
      no_recent_demand: 4,
    }

    return (
      urgency[a.demandVsStock] - urgency[b.demandVsStock] ||
      b.suggestedReorderQuantity - a.suggestedReorderQuantity ||
      b.weeklyVelocity - a.weeklyVelocity
    )
  })
  const page = Math.max(1, Math.floor(options.page ?? 1))
  const pageSize = options.pageSize
    ? Math.min(Math.max(Math.floor(options.pageSize), 1), 100)
    : Math.max(sortedByAttention.length, 1)
  const pageStart = (page - 1) * pageSize

  const fastMovingProducts = analyses
    .filter((item) => item.classification === 'fast_moving')
    .sort((a, b) => b.weeklyVelocity - a.weeklyVelocity)
    .slice(0, 10)

  const slowMovingProducts = analyses
    .filter((item) => item.classification === 'slow_moving')
    .sort((a, b) => a.unitsSold - b.unitsSold || b.currentStock - a.currentStock)
    .slice(0, 10)

  const reorderSuggestions = analyses
    .filter(
      (item) =>
        item.suggestedReorderQuantity > 0 ||
        item.demandVsStock === 'stockout_risk' ||
        item.demandVsStock === 'stocked_out' ||
        item.currentStock <= item.lowStockThreshold
    )
    .sort(
      (a, b) =>
        b.suggestedReorderQuantity - a.suggestedReorderQuantity ||
        b.weeklyVelocity - a.weeklyVelocity
    )
    .slice(0, 20)

  const totalUnitsInStock = analyses.reduce(
    (sum, item) => sum + item.currentStock,
    0
  )
  const inventoryValue = analyses.reduce(
    (sum, item) => sum + item.currentStock * item.purchasePrice,
    0
  )
  const stockoutEventCount = analyses.reduce(
    (sum, item) => sum + item.stockoutEvents,
    0
  )

  const previousUnitsSold = previousSales.reduce(
    (sum, row) => sum + row.quantity,
    0
  )
  const currentUnitsSold = currentSales.reduce(
    (sum, row) => sum + row.quantity,
    0
  )
  const demandChangePercent = percentChange(
    currentUnitsSold,
    previousUnitsSold
  )

  const fastMovingCount = analyses.filter(
    (item) => item.classification === 'fast_moving'
  ).length
  const slowMovingCount = analyses.filter(
    (item) => item.classification === 'slow_moving'
  ).length
  const lowStockCount = analyses.filter(
    (item) => item.currentStock <= item.lowStockThreshold
  ).length
  const outOfStockCount = analyses.filter(
    (item) => item.currentStock <= 0
  ).length
  const needingReorderCount = analyses.filter(
    (item) => item.suggestedReorderQuantity > 0
  ).length

  const topVelocityProduct = fastMovingProducts[0]

  const narrativeLines = [
    `Inventory currently holds ${totalUnitsInStock} unit(s) across ${analyses.length} active product(s).`,
    `${fastMovingCount} product(s) are fast-moving and ${slowMovingCount} product(s) are slow-moving.`,
    `${needingReorderCount} product(s) have a suggested reorder quantity based on ${coverDays} days of demand cover with a ${safetyFactor}x safety factor.`,
    topVelocityProduct
      ? `The fastest-moving product is ${topVelocityProduct.name} at ${topVelocityProduct.weeklyVelocity} unit(s) per week.`
      : null,
    demandChangePercent === null
      ? null
      : `Total unit demand changed by ${demandChangePercent}% compared with the previous period.`,
    outOfStockCount > 0
      ? `${outOfStockCount} product(s) are currently out of stock.`
      : null,
    lowStockCount > 0
      ? `${lowStockCount} product(s) are at or below their low-stock threshold.`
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
    settings: {
      reorderCoverDays: coverDays,
      reorderSafetyFactor: safetyFactor,
    },
    summary: {
      totalProducts: analyses.length,
      totalUnitsInStock,
      inventoryValue: round(inventoryValue),
      fastMovingCount,
      slowMovingCount,
      lowStockCount,
      outOfStockCount,
      needingReorderCount,
      stockoutEventCount,
      demandChangePercent,
      unitsSold: currentUnitsSold,
      previousUnitsSold,
    },
    products: options.pageSize
      ? sortedByAttention.slice(pageStart, pageStart + pageSize)
      : sortedByAttention,
    pagination: {
      page,
      pageSize,
      total: sortedByAttention.length,
      totalPages: Math.max(1, Math.ceil(sortedByAttention.length / pageSize)),
    },
    fastMovingProducts,
    slowMovingProducts,
    reorderSuggestions,
    narrative: narrativeLines.join(' '),
    summaryText: narrativeLines.join(' '),
    methodology: {
      velocity:
        'Sales velocity is units sold on non-cancelled orders divided by the number of days in the reporting period.',
      turnover:
        'Inventory turnover estimates average stock from current stock and net stock movements in the period.',
      reorder:
        'Suggested reorder quantity is the target cover minus current stock, where target = ceil(daily velocity x cover days x safety factor).',
      stockouts:
        'Stockout events count stock movements that left a product with zero quantity during the period.',
      limitations:
        'Velocity assumes recent demand continues. Supplier lead times are not stored, so reorder suggestions are estimates, not purchase orders.',
    },
    generatedAt: new Date(),
  }
}

export const getStockoutFrequency = async (
  businessId: string,
  options: DateRangeInput = {}
) => {
  const range = resolveAnalyticsRange(options)
  const movements = await getMovementAggregates(
    businessId,
    range.from,
    range.to
  )

  return [...movements.entries()]
    .map(([productId, row]) => ({
      productId,
      stockoutEvents: row.stockoutEvents,
      movementCount: row.movementCount,
    }))
    .filter((item) => item.stockoutEvents > 0)
    .sort((a, b) => b.stockoutEvents - a.stockoutEvents)
}

export const getReorderSuggestions = async (
  businessId: string,
  options: DateRangeInput = {}
) => {
  const analysis = await getInventoryIntelligence(businessId, options)
  return {
    range: analysis.range,
    settings: analysis.settings,
    suggestions: analysis.reorderSuggestions,
  }
}

export const getAverageInventoryTurnover = async (
  businessId: string,
  options: DateRangeInput = {}
) => {
  const analysis = await getInventoryIntelligence(businessId, options)
  const ratios = analysis.products
    .map((product) => product.turnoverRatio)
    .filter((value): value is number => value !== null)

  return ratios.length > 0
    ? round(ratios.reduce((sum, value) => sum + value, 0) / ratios.length, 2)
    : null
}
