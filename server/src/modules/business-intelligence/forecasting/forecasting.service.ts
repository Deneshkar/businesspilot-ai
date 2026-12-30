import mongoose from 'mongoose'

import Order from '../../../models/Order'
import Product from '../../../models/Product'
import SalesForecast, {
  type ForecastModelName,
} from '../../../models/SalesForecast'
import { BadRequestError, NotFoundError } from '../../../utils/errors'
import {
  addDays,
  buildPaymentRevenueStages,
  formatDayKey,
  formatMonthKey,
  getPaidRevenue,
  listDays,
  listMonths,
  monthLabel,
  dayLabel,
  round,
  startOfUtcDay,
  subtractMonthsUtc,
} from '../analytics/analytics.helpers'
import {
  advancePeriod,
  chooseBestModel,
  calculateForecastMetrics,
  formatPeriodLabel,
  summarizeForecastConfidence,
  type ForecastMetrics,
  type ForecastPoint,
  type SeriesPoint,
} from './forecasting.models'

export interface ForecastProductOptions {
  productId?: string
  horizon?: number
  granularity?: 'day' | 'month'
  limit?: number
  store?: boolean
  userId?: string
}

export interface MonthlyForecastOptions {
  months?: number
  store?: boolean
  userId?: string
}

interface ForecastPointResult {
  periodStart: Date
  label: string
  predicted: number
  lowerBound: number
  upperBound: number
}

export interface ForecastResult {
  forecastId?: string
  scope: 'product_demand' | 'monthly_sales'
  metric: 'units' | 'revenue'
  productId: string | null
  productName: string | null
  sku: string | null
  granularity: 'day' | 'month'
  model: ForecastModelName
  horizon: number
  currency: string | null
  history: Array<{
    periodStart: Date
    label: string
    value: number
  }>
  historyPoints: number
  predictions: ForecastPointResult[]
  metrics: ForecastMetrics
  confidence: number
  confidenceLabel: 'low' | 'medium' | 'high'
  datasetStart: Date | null
  datasetEnd: Date | null
  status: 'completed' | 'insufficient_data'
  summary: string
  limitations: string[]
  generatedAt: Date
}

const toPoint = (key: string, granularity: 'day' | 'month'): Date => {
  if (granularity === 'month') {
    const [year, month] = key.split('-').map(Number)
    return new Date(Date.UTC(year, month - 1, 1))
  }

  return new Date(`${key}T00:00:00.000Z`)
}

const labelForKey = (
  key: string,
  granularity: 'day' | 'month'
): string =>
  granularity === 'month' ? monthLabel(key) : dayLabel(key)

const dayKeyOf = (date: Date): string => formatDayKey(date)
const monthKeyOf = (date: Date): string => formatMonthKey(date)

const buildSeriesFromMap = (
  keys: string[],
  values: Map<string, number>,
  granularity: 'day' | 'month'
): SeriesPoint[] =>
  keys.map((key) => ({
    periodStart: toPoint(key, granularity),
    value: round(values.get(key) ?? 0, 2),
  }))

const getProductSeriesRange = (
  granularity: 'day' | 'month',
  now = new Date()
): { from: Date; to: Date } => {
  if (granularity === 'month') {
    return {
      from: new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 23, 1)
      ),
      to: now,
    }
  }

  return {
    from: new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000),
    to: now,
  }
}

const getProductDemandSeries = async (
  businessId: string,
  productId: string,
  granularity: 'day' | 'month',
  from: Date,
  to: Date
): Promise<SeriesPoint[]> => {
  const productObjectId = new mongoose.Types.ObjectId(productId)
  const rows = await Order.aggregate([
    {
      $match: {
        businessId: new mongoose.Types.ObjectId(businessId),
        status: { $ne: 'cancelled' },
        createdAt: { $gte: from, $lte: to },
        'items.productId': productObjectId,
      },
    },
    { $unwind: '$items' },
    { $match: { 'items.productId': productObjectId } },
    {
      $group: {
        _id: {
          $dateToString: {
            format: granularity === 'month' ? '%Y-%m' : '%Y-%m-%d',
            date: '$createdAt',
            timezone: 'UTC',
          },
        },
        value: { $sum: { $ifNull: ['$items.quantity', 0] } },
      },
    },
  ])

  const values = new Map<string, number>()
  for (const row of rows) {
    if (typeof row._id === 'string' && Number.isFinite(row.value)) {
      values.set(row._id, Math.max(0, Number(row.value)))
    }
  }

  const keys =
    granularity === 'month'
      ? listMonths(from, to)
      : listDays(from, to)

  return buildSeriesFromMap(keys, values, granularity)
}

const getRevenueSeries = async (
  businessId: string,
  granularity: 'day' | 'month',
  from: Date,
  to: Date
): Promise<SeriesPoint[]> => {
  const rows = await Order.aggregate([
    ...buildPaymentRevenueStages(businessId, from, to),
    {
      $group: {
        _id: {
          $dateToString: {
            format: granularity === 'month' ? '%Y-%m' : '%Y-%m-%d',
            date: '$effectivePaidAt',
            timezone: 'UTC',
          },
        },
        value: { $sum: '$effectiveAmount' },
      },
    },
  ])

  const values = new Map<string, number>()
  for (const row of rows) {
    if (typeof row._id === 'string' && Number.isFinite(row.value)) {
      values.set(row._id, round(Math.max(0, Number(row.value))))
    }
  }

  if (values.size === 0) {
    return []
  }

  const firstRecordedKey = [...values.keys()].sort()[0]
  const firstRecordedDate = toPoint(firstRecordedKey, granularity)

  const keys =
    granularity === 'month'
      ? listMonths(firstRecordedDate, to)
      : listDays(firstRecordedDate, to)

  return buildSeriesFromMap(keys, values, granularity)
}

const buildLimitations = (input: {
  historyPoints: number
  granularity: 'day' | 'month'
  hasValues: boolean
  metrics: ForecastMetrics
}): string[] => {
  const limitations = [
    'Forecasts are estimates based on historical data and are not guaranteed outcomes.',
    'Prediction intervals are approximate 95% intervals derived from historical residuals.',
    'Promotions, seasonality, supply constraints and market changes are not explicitly modelled.',
  ]

  if (!input.hasValues) {
    limitations.push(
      'No historical values were recorded for this series, so the forecast is zero.'
    )
  } else if (input.historyPoints < 4) {
    limitations.push(
      'Very little historical data is available; confidence in this forecast is low.'
    )
  } else if (input.historyPoints < (input.granularity === 'day' ? 28 : 6)) {
    limitations.push(
      'The historical series is short relative to the forecast horizon, increasing uncertainty.'
    )
  }

  if (input.metrics.sampleSize === 0) {
    limitations.push(
      'Backtest accuracy could not be evaluated because there were too few historical periods.'
    )
  } else if (input.metrics.wape === null) {
    limitations.push(
      'Holdout periods had no positive actual values, so percentage forecast accuracy could not be measured; confidence is kept low.'
    )
  }

  return limitations
}

const buildForecastSummary = (input: {
  label: string
  granularity: 'day' | 'month'
  horizon: number
  totalPredicted: number
  unit: 'units' | 'LKR'
  model: ForecastModelName
  metrics: ForecastMetrics
  confidenceLabel: 'low' | 'medium' | 'high'
}): string => {
  const periodWord =
    input.granularity === 'month' ? 'month' : 'day'
  const horizonText =
    input.granularity === 'month'
      ? `next ${input.horizon} month(s)`
      : `next ${input.horizon} day(s)`
  const accuracyText =
    input.metrics.wape !== null
      ? ` Backtest WAPE was ${input.metrics.wape}% (lower is better).`
      : input.metrics.mae !== null
        ? ` Backtest MAE was ${input.metrics.mae}.`
        : ' Backtest accuracy could not be computed.'

  return `Predicted ${input.label} demand for the ${horizonText} is ${round(input.totalPredicted, 2)} ${input.unit}. The ${input.model.replace(/_/g, ' ')} model was selected.${accuracyText} Confidence is ${input.confidenceLabel}. Forecasts are estimates, not guaranteed outcomes. (${periodWord} resolution)`
}

const persistForecast = async (
  businessId: string,
  result: ForecastResult,
  userId?: string
) => {
  if (userId && !mongoose.isValidObjectId(userId)) {
    userId = undefined
  }

  const doc = await SalesForecast.create({
    businessId,
    scope: result.scope,
    productId: result.productId ?? null,
    productName: result.productName ?? null,
    sku: result.sku ?? null,
    metric: result.metric,
    granularity: result.granularity,
    model: result.model,
    horizon: result.horizon,
    predictions: result.predictions.map((point) => ({
      periodStart: point.periodStart,
      label: point.label,
      predicted: point.predicted,
      lowerBound: point.lowerBound,
      upperBound: point.upperBound,
    })),
    metrics: result.metrics,
    datasetStart: result.datasetStart,
    datasetEnd: result.datasetEnd,
    summary: result.summary,
    limitations: result.limitations,
    status: result.status,
    generatedBy: userId ?? null,
    generatedAt: result.generatedAt,
  })

  return String(doc._id)
}

const buildForecastResult = (input: {
  scope: 'product_demand' | 'monthly_sales'
  metric: 'units' | 'revenue'
  product?: { _id: unknown; name: string; sku: string } | null
  granularity: 'day' | 'month'
  series: SeriesPoint[]
  horizon: number
}): ForecastResult => {
  const { series, granularity, horizon } = input
  const options = {
    horizon,
    granularity,
    seasonLength: granularity === 'day' ? 7 : 12,
  }

  const best = chooseBestModel({ series, options })
  const values = series.map((point) => point.value)
  const hasValues = values.some((value) => value > 0)
  const historyPoints = series.filter((point) => point.value > 0).length

  const confidenceInfo = summarizeForecastConfidence(
    best.result.metrics,
    historyPoints
  )
  const limitations = buildLimitations({
    historyPoints,
    granularity,
    hasValues,
    metrics: best.result.metrics,
  })

  const totalPredicted = best.result.predictions.reduce(
    (sum, point) => sum + point.predicted,
    0
  )
  const label = input.product
    ? input.product.name
    : granularity === 'month'
      ? 'monthly paid revenue'
      : 'paid revenue'

  const summary = buildForecastSummary({
    label,
    granularity,
    horizon,
    totalPredicted,
    unit: input.metric === 'revenue' ? 'LKR' : 'units',
    model: best.result.model,
    metrics: best.result.metrics,
    confidenceLabel: confidenceInfo.label,
  })

  const history = series.map((point, index) => ({
    periodStart: point.periodStart,
    label: formatPeriodLabel(point.periodStart, granularity),
    value: round(point.value, 2),
    _index: index,
  }))

  return {
    scope: input.scope,
    metric: input.metric,
    productId: input.product ? String(input.product._id) : null,
    productName: input.product?.name ?? null,
    sku: input.product?.sku ?? null,
    granularity,
    model: best.result.model,
    horizon,
    currency: input.metric === 'revenue' ? 'LKR' : null,
    history: history.map(({ _index: _ignored, ...point }) => point),
    historyPoints,
    predictions: best.result.predictions.map((point) => ({
      periodStart: point.periodStart,
      label: point.label,
      predicted: point.predicted,
      lowerBound: point.lowerBound,
      upperBound: point.upperBound,
    })),
    metrics: best.result.metrics,
    confidence: confidenceInfo.confidence,
    confidenceLabel: confidenceInfo.label,
    datasetStart: series[0]?.periodStart ?? null,
    datasetEnd: series[series.length - 1]?.periodStart ?? null,
    status: hasValues ? 'completed' : 'insufficient_data',
    summary,
    limitations,
    generatedAt: new Date(),
  } satisfies ForecastResult
}

export const forecastProductDemand = async (
  businessId: string,
  options: ForecastProductOptions = {}
): Promise<ForecastResult> => {
  if (!options.productId) {
    throw new BadRequestError('productId is required')
  }

  if (!mongoose.isValidObjectId(options.productId)) {
    throw new BadRequestError('Invalid product ID')
  }

  const product = await Product.findOne({
    _id: options.productId,
    businessId,
    isActive: true,
  })
    .select('name sku')
    .lean()

  if (!product) {
    throw new NotFoundError('Product not found')
  }

  const granularity = options.granularity ?? 'day'
  const horizon =
    granularity === 'month'
      ? Math.min(Math.max(options.horizon ?? 3, 1), 12)
      : Math.min(Math.max(options.horizon ?? 30, 1), 90)

  const range = getProductSeriesRange(granularity)
  const series = await getProductDemandSeries(
    businessId,
    options.productId,
    granularity,
    range.from,
    range.to
  )

  const result = buildForecastResult({
    scope: 'product_demand',
    metric: 'units',
    product,
    granularity,
    series,
    horizon,
  })

  if (options.store) {
    result.forecastId = await persistForecast(
      businessId,
      result,
      options.userId
    )
  }

  return result
}

export const getProductDemandForecasts = async (
  businessId: string,
  options: ForecastProductOptions = {}
) => {
  if (options.productId) {
    const forecast = await forecastProductDemand(businessId, options)
    return {
      count: 1,
      forecasts: [forecast],
    }
  }

  const limit = Math.min(Math.max(options.limit ?? 5, 1), 20)
  const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000)

  const topProducts = await Order.aggregate([
    {
      $match: {
        businessId: new mongoose.Types.ObjectId(businessId),
        status: { $ne: 'cancelled' },
        createdAt: { $gte: since },
      },
    },
    { $unwind: '$items' },
    {
      $group: {
        _id: '$items.productId',
        quantity: { $sum: '$items.quantity' },
      },
    },
    { $sort: { quantity: -1 } },
    { $limit: limit },
  ])

  let productIds = topProducts
    .map((row) => String(row._id))
    .filter((id) => mongoose.isValidObjectId(id))

  if (productIds.length === 0) {
    const products = await Product.find({ businessId, isActive: true })
      .select('_id')
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean()
    productIds = products.map((product) => String(product._id))
  }

  const forecasts: ForecastResult[] = []
  for (const productId of productIds) {
    try {
      forecasts.push(
        await forecastProductDemand(businessId, {
          ...options,
          productId,
          limit: undefined,
        })
      )
    } catch (error) {
      if (!(error instanceof NotFoundError)) {
        throw error
      }
    }
  }

  return {
    count: forecasts.length,
    forecasts,
  }
}

export const forecastMonthlySales = async (
  businessId: string,
  options: MonthlyForecastOptions = {}
): Promise<ForecastResult> => {
  const horizon = Math.min(Math.max(options.months ?? 3, 1), 12)
  const range = getProductSeriesRange('month', new Date())
  const series = await getRevenueSeries(
    businessId,
    'month',
    range.from,
    range.to
  )

  const result = buildForecastResult({
    scope: 'monthly_sales',
    metric: 'revenue',
    product: null,
    granularity: 'month',
    series,
    horizon,
  })

  if (options.store) {
    result.forecastId = await persistForecast(
      businessId,
      result,
      options.userId
    )
  }

  return result
}

interface StoredForecastLike {
  _id: unknown
  scope: 'product_demand' | 'monthly_sales'
  productId: unknown
  productName?: string | null
  sku?: string | null
  metric: 'units' | 'revenue'
  granularity: 'day' | 'month'
  model: ForecastModelName
  horizon: number
  predictions: Array<{
    periodStart: Date
    label: string
    predicted: number
    lowerBound: number
    upperBound: number
  }>
  metrics?: ForecastMetrics
  summary?: string | null
  limitations?: string[]
  status?: string
  generatedAt?: Date
}

const getActualsForForecast = async (
  businessId: string,
  forecast: StoredForecastLike,
  now: Date
): Promise<Array<{ periodStart: Date; predicted: number; actual: number }>> => {
  const completed = forecast.predictions.filter((point) => {
    const periodEnd = advancePeriod(
      new Date(point.periodStart),
      forecast.granularity
    )
    return periodEnd.getTime() <= now.getTime()
  })

  if (completed.length === 0) {
    return []
  }

  const firstDate = new Date(completed[0].periodStart)
  const lastDate = new Date(
    completed[completed.length - 1].periodStart
  )
  const lastPeriodEnd = new Date(
    advancePeriod(lastDate, forecast.granularity).getTime() - 1
  )

  if (forecast.scope === 'product_demand') {
    if (!forecast.productId) {
      return []
    }

    const series = await getProductDemandSeries(
      businessId,
      String(forecast.productId),
      forecast.granularity,
      firstDate,
      lastPeriodEnd
    )
    const map = new Map<string, number>()
    for (const point of series) {
      const key =
        forecast.granularity === 'month'
          ? monthKeyOf(point.periodStart)
          : dayKeyOf(point.periodStart)
      map.set(key, point.value)
    }

    return completed.map((point) => {
      const key =
        forecast.granularity === 'month'
          ? monthKeyOf(new Date(point.periodStart))
          : dayKeyOf(new Date(point.periodStart))

      return {
        periodStart: new Date(point.periodStart),
        predicted: point.predicted,
        actual: round(map.get(key) ?? 0),
      }
    })
  }

  const actuals: Array<{
    periodStart: Date
    predicted: number
    actual: number
  }> = []

  const rows = await Order.aggregate([
    ...buildPaymentRevenueStages(businessId, firstDate, lastPeriodEnd),
    {
      $group: {
        _id: {
          $dateToString: {
            format: '%Y-%m',
            date: '$effectivePaidAt',
            timezone: 'UTC',
          },
        },
        actual: { $sum: '$effectiveAmount' },
      },
    },
  ])
  const actualByMonth = new Map(
    rows.map((row) => [row._id, round(Number(row.actual ?? 0))])
  )

  for (const point of completed) {
    const start = new Date(point.periodStart)
    actuals.push({
      periodStart: start,
      predicted: point.predicted,
      actual: actualByMonth.get(monthKeyOf(start)) ?? 0,
    })
  }

  return actuals
}

export const evaluateStoredForecast = async (
  businessId: string,
  forecast: StoredForecastLike,
  now = new Date()
) => {
  const actuals = await getActualsForForecast(businessId, forecast, now)
  const metrics =
    actuals.length > 0
      ? calculateForecastMetrics(
          actuals.map((item) => item.actual),
          actuals.map((item) => item.predicted)
        )
      : { mae: null, rmse: null, mape: null, wape: null, sampleSize: 0 }

  return {
    evaluatedPoints: actuals.length,
    actuals: actuals.map((item) => ({
      periodStart: item.periodStart,
      predicted: item.predicted,
      actual: item.actual,
      error: round(item.predicted - item.actual),
    })),
    metrics,
  }
}

export const evaluateForecastsForBusiness = async (
  businessId: string,
  options: { limit?: number; now?: Date } = {}
) => {
  const limit = Math.min(Math.max(options.limit ?? 100, 1), 500)
  const now = options.now ?? new Date()
  const [monthlyForecasts, productForecasts] = await Promise.all([
    SalesForecast.find({ businessId, scope: 'monthly_sales' })
      .sort({ generatedAt: -1 })
      .limit(limit)
      .lean(),
    SalesForecast.find({ businessId, scope: 'product_demand' })
      .sort({ generatedAt: -1 })
      .limit(limit)
      .lean(),
  ])
  const forecasts = [...monthlyForecasts, ...productForecasts]
  let evaluatedForecastCount = 0
  let evaluatedPointCount = 0
  const wapeValues: number[] = []
  const maeValues: number[] = []

  for (const forecast of forecasts) {
    const evaluation = await evaluateStoredForecast(
      businessId,
      forecast as unknown as StoredForecastLike,
      now
    )
    await SalesForecast.updateOne(
      { _id: forecast._id, businessId },
      {
        $set: {
          accuracyEvaluation: {
            evaluatedAt: now,
            evaluatedPoints: evaluation.evaluatedPoints,
            actuals: evaluation.actuals,
            metrics: evaluation.metrics,
          },
        },
      }
    )
    if (evaluation.evaluatedPoints > 0) evaluatedForecastCount += 1
    evaluatedPointCount += evaluation.evaluatedPoints
    if (evaluation.metrics.wape !== null) {
      wapeValues.push(evaluation.metrics.wape)
    }
    if (evaluation.metrics.mae !== null) {
      maeValues.push(evaluation.metrics.mae)
    }
  }

  const average = (values: number[]) =>
    values.length > 0
      ? round(values.reduce((sum, value) => sum + value, 0) / values.length, 2)
      : null
  return {
    forecastCount: forecasts.length,
    evaluatedForecastCount,
    evaluatedPointCount,
    averageWape: average(wapeValues),
    averageMae: average(maeValues),
  }
}

export const getForecastHistory = async (
  businessId: string,
  options: {
    scope?: 'product_demand' | 'monthly_sales'
    productId?: string
    limit?: number
  } = {}
) => {
  const filter: Record<string, unknown> = { businessId }

  if (options.scope) {
    filter.scope = options.scope
  }

  if (options.productId) {
    if (!mongoose.isValidObjectId(options.productId)) {
      throw new BadRequestError('Invalid product ID')
    }
    filter.productId = options.productId
  }

  const limit = Math.min(Math.max(options.limit ?? 20, 1), 50)
  const forecasts = await SalesForecast.find(filter)
    .sort({ generatedAt: -1 })
    .limit(limit)
    .lean()

  const evaluated = []
  for (const forecast of forecasts) {
    const evaluation = await evaluateStoredForecast(
      businessId,
      forecast as unknown as StoredForecastLike
    )
    evaluated.push({
      ...forecast,
      forecastId: String(forecast._id),
      evaluation,
    })
  }

  const accuracyRows = evaluated.filter(
    (forecast) => forecast.evaluation.evaluatedPoints > 0
  )
  const historicalAccuracy =
    accuracyRows.length === 0
      ? null
      : {
          evaluatedForecastCount: accuracyRows.length,
          evaluatedPointCount: accuracyRows.reduce(
            (sum, row) => sum + row.evaluation.evaluatedPoints,
            0
          ),
          averageWape:
            (() => {
              const values = accuracyRows
                .map((row) => row.evaluation.metrics.wape)
                .filter((value): value is number => value !== null)
              return values.length > 0
                ? round(
                    values.reduce((sum, value) => sum + value, 0) /
                      values.length,
                    2
                  )
                : null
            })(),
          averageMae:
            (() => {
              const values = accuracyRows
                .map((row) => row.evaluation.metrics.mae)
                .filter((value): value is number => value !== null)
              return values.length > 0
                ? round(
                    values.reduce((sum, value) => sum + value, 0) /
                      values.length,
                    2
                  )
                : null
            })(),
        }

  return {
    count: evaluated.length,
    forecasts: evaluated,
    historicalAccuracy,
  }
}

export const generateForecastsForBusiness = async (
  businessId: string,
  options: { userId?: string; limit?: number } = {}
) => {
  const monthly = await forecastMonthlySales(businessId, {
    months: 3,
    store: true,
    userId: options.userId,
  })

  const productForecasts = await getProductDemandForecasts(businessId, {
    limit: options.limit ?? 5,
    horizon: 30,
    granularity: 'day',
    store: true,
    userId: options.userId,
  })

  return {
    businessId,
    monthly,
    productForecasts: productForecasts.forecasts,
    storedCount: 1 + productForecasts.forecasts.length,
  }
}

export const generateAllForecastsForBusiness = generateForecastsForBusiness

export const getForecastLabels = (granularity: 'day' | 'month') => ({
  day: granularity === 'day' ? dayLabel(formatDayKey(new Date())) : null,
  month:
    granularity === 'month'
      ? monthLabel(formatMonthKey(new Date()))
      : null,
})

export const addForecastDays = addDays
export const startOfForecastDay = startOfUtcDay
export const subtractForecastMonths = subtractMonthsUtc
export const formatForecastPoint = (
  point: ForecastPoint
) => `${point.label}: ${point.predicted}`
