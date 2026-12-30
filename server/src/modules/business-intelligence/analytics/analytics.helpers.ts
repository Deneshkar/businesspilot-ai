import mongoose, { type PipelineStage } from 'mongoose'

import Order from '../../../models/Order'
import { BadRequestError } from '../../../utils/errors'

export const ANALYTICS_PERIODS = [
  '7d',
  '30d',
  '90d',
  '6m',
  '12m',
] as const

export type AnalyticsPeriod = (typeof ANALYTICS_PERIODS)[number]

export interface AnalyticsRange {
  from: Date
  to: Date
  period: AnalyticsPeriod | 'custom'
  days: number
}

export interface DateRangeInput {
  period?: string
  from?: Date
  to?: Date
}

const DAY_MS = 24 * 60 * 60 * 1000

export const round = (value: number, digits = 2): number => {
  if (!Number.isFinite(value)) {
    return 0
  }

  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

export const startOfUtcDay = (date: Date): Date =>
  new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate()
    )
  )

export const endOfUtcDay = (date: Date): Date =>
  new Date(startOfUtcDay(date).getTime() + DAY_MS - 1)

export const subtractMonthsUtc = (date: Date, months: number): Date => {
  const result = new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth() - months,
      1,
      0,
      0,
      0,
      0
    )
  )
  result.setUTCMonth(result.getUTCMonth() + 1)
  result.setUTCDate(0)
  result.setUTCHours(
    date.getUTCHours(),
    date.getUTCMinutes(),
    date.getUTCSeconds(),
    date.getUTCMilliseconds()
  )
  return result
}

const isAnalyticsPeriod = (
  value: string
): value is AnalyticsPeriod =>
  (ANALYTICS_PERIODS as readonly string[]).includes(value)

export const resolveAnalyticsRange = (
  input: DateRangeInput = {},
  now = new Date()
): AnalyticsRange => {
  const customFrom = input.from
  const customTo = input.to

  if (customFrom && Number.isNaN(customFrom.getTime())) {
    throw new BadRequestError('Invalid from date')
  }

  if (customTo && Number.isNaN(customTo.getTime())) {
    throw new BadRequestError('Invalid to date')
  }

  if (customFrom && customTo && customFrom > customTo) {
    throw new BadRequestError('from date must be before to date')
  }

  if (customFrom || customTo) {
    const to = customTo ?? now
    const from = customFrom ?? new Date(to.getTime() - 30 * DAY_MS)

    if (from > to) {
      throw new BadRequestError('from date must be before to date')
    }

    return {
      from,
      to,
      period: 'custom',
      days: Math.max(1, Math.ceil((to.getTime() - from.getTime()) / DAY_MS)),
    }
  }

  const requested = input.period ?? '30d'

  if (!isAnalyticsPeriod(requested)) {
    throw new BadRequestError(
      `Period must be one of: ${ANALYTICS_PERIODS.join(', ')}`
    )
  }

  const to = now
  let from: Date

  switch (requested) {
    case '7d':
      from = new Date(to.getTime() - 7 * DAY_MS)
      break
    case '90d':
      from = new Date(to.getTime() - 90 * DAY_MS)
      break
    case '6m':
      from = subtractMonthsUtc(to, 6)
      break
    case '12m':
      from = subtractMonthsUtc(to, 12)
      break
    case '30d':
    default:
      from = new Date(to.getTime() - 30 * DAY_MS)
      break
  }

  return {
    from,
    to,
    period: requested,
    days: Math.max(1, Math.ceil((to.getTime() - from.getTime()) / DAY_MS)),
  }
}

export const getPreviousRange = (
  range: AnalyticsRange
): { from: Date; to: Date } => {
  const duration = range.to.getTime() - range.from.getTime()
  return {
    from: new Date(range.from.getTime() - duration - 1),
    to: new Date(range.from.getTime() - 1),
  }
}

export const percentChange = (
  current: number,
  previous: number
): number | null => {
  if (!Number.isFinite(current) || !Number.isFinite(previous)) {
    return null
  }

  if (previous === 0) {
    return current === 0 ? 0 : null
  }

  return round(((current - previous) / Math.abs(previous)) * 100, 2)
}

export const formatDayKey = (date: Date): string =>
  date.toISOString().slice(0, 10)

export const formatMonthKey = (date: Date): string =>
  date.toISOString().slice(0, 7)

export const addDays = (date: Date, days: number): Date =>
  new Date(date.getTime() + days * DAY_MS)

export const listDays = (from: Date, to: Date): string[] => {
  const days: string[] = []
  let cursor = startOfUtcDay(from)
  const end = startOfUtcDay(to)

  while (cursor <= end && days.length < 3700) {
    days.push(formatDayKey(cursor))
    cursor = addDays(cursor, 1)
  }

  return days
}

export const listMonths = (from: Date, to: Date): string[] => {
  const months: string[] = []
  let cursor = new Date(
    Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1)
  )
  const end = new Date(
    Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), 1)
  )

  while (cursor <= end && months.length < 240) {
    months.push(formatMonthKey(cursor))
    cursor = new Date(
      Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 1)
    )
  }

  return months
}

export const monthLabel = (monthKey: string): string => {
  const [year, month] = monthKey.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, 1))

  return date.toLocaleString('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export const dayLabel = (dayKey: string): string => {
  const [year, month, day] = dayKey.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))

  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

export const PAID_AMOUNT_EXPR = {
  $cond: [
    { $gt: [{ $size: { $ifNull: ['$payments', []] } }, 0] },
    { $sum: '$payments.amount' },
    { $ifNull: ['$amountPaid', 0] },
  ],
}

/**
 * Pipeline stages that expand actual recorded payments and apply the
 * reporting date range to the payment date (or order date when payment
 * detail is unavailable). Always scoped to a single business.
 */
export const buildPaymentRevenueStages = (
  businessId: string,
  from: Date,
  to: Date
): PipelineStage[] => [
  {
    $match: {
      businessId: new mongoose.Types.ObjectId(businessId),
      status: { $ne: 'cancelled' },
      $or: [
        { createdAt: { $gte: from, $lte: to } },
        { 'payments.paidAt': { $gte: from, $lte: to } },
      ],
    },
  },
  {
    $addFields: {
      hasPayments: {
        $gt: [{ $size: { $ifNull: ['$payments', []] } }, 0],
      },
    },
  },
  {
    $unwind: {
      path: '$payments',
      preserveNullAndEmptyArrays: true,
    },
  },
  {
    $addFields: {
      effectiveAmount: {
        $cond: [
          '$hasPayments',
          { $ifNull: ['$payments.amount', 0] },
          { $ifNull: ['$amountPaid', 0] },
        ],
      },
      effectivePaidAt: {
        $cond: [
          '$hasPayments',
          { $ifNull: ['$payments.paidAt', '$createdAt'] },
          '$createdAt',
        ],
      },
    },
  },
  {
    $match: {
      effectiveAmount: { $gt: 0 },
      effectivePaidAt: { $gte: from, $lte: to },
    },
  },
]

export const getPaidRevenue = async (
  businessId: string,
  from: Date,
  to: Date
): Promise<number> => {
  const result = await Order.aggregate([
    ...buildPaymentRevenueStages(businessId, from, to),
    {
      $group: {
        _id: null,
        revenue: { $sum: '$effectiveAmount' },
      },
    },
  ])

  return round(result[0]?.revenue ?? 0)
}

export const clampNonNegative = (value: number): number =>
  Number.isFinite(value) ? Math.max(0, value) : 0
