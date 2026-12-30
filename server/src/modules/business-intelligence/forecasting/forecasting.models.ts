import type { ForecastModelName } from '../../../models/SalesForecast'

export interface SeriesPoint {
  periodStart: Date
  value: number
}

export interface ForecastPoint {
  periodStart: Date
  label: string
  predicted: number
  lowerBound: number
  upperBound: number
}

export interface ForecastMetrics {
  mae: number | null
  rmse: number | null
  mape: number | null
  wape: number | null
  sampleSize: number
}

export interface ForecastModelOptions {
  horizon: number
  granularity: 'day' | 'month'
  window?: number
  alpha?: number
  beta?: number
  seasonLength?: number
  intervalZ?: number
}

export interface ModelForecastResult {
  model: ForecastModelName
  predictions: ForecastPoint[]
  residuals: number[]
  scalarPredictions: number[]
}

const DAY_MS = 24 * 60 * 60 * 1000
const DEFAULT_INTERVAL_Z = 1.96

const round = (value: number, digits = 3): number => {
  if (!Number.isFinite(value)) {
    return 0
  }

  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

export const advancePeriod = (
  date: Date,
  granularity: 'day' | 'month'
): Date => {
  if (granularity === 'day') {
    return new Date(date.getTime() + DAY_MS)
  }

  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)
  )
}

export const buildFutureDates = (
  lastDate: Date,
  granularity: 'day' | 'month',
  horizon: number
): Date[] => {
  const dates: Date[] = []
  let cursor = lastDate

  for (let index = 0; index < horizon; index += 1) {
    cursor = advancePeriod(cursor, granularity)
    dates.push(cursor)
  }

  return dates
}

export const formatPeriodLabel = (
  date: Date,
  granularity: 'day' | 'month'
): string => {
  if (granularity === 'month') {
    return date.toLocaleString('en-US', {
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    })
  }

  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

const standardDeviation = (values: number[]): number => {
  if (values.length === 0) {
    return 0
  }

  const mean =
    values.reduce((sum, value) => sum + value, 0) / values.length
  const variance =
    values.reduce((sum, value) => sum + (value - mean) ** 2, 0) /
    values.length

  return Math.sqrt(variance)
}

const finalizePredictions = (
  values: number[],
  futureDates: Date[],
  granularity: 'day' | 'month',
  residuals: number[],
  intervalZ = DEFAULT_INTERVAL_Z
): ForecastPoint[] => {
  const sigma = standardDeviation(residuals)

  return values.map((rawValue, index) => {
    const predicted = round(Math.max(0, rawValue), 2)
    const spread = round(intervalZ * sigma, 2)

    return {
      periodStart: futureDates[index] ?? new Date(),
      label: formatPeriodLabel(
        futureDates[index] ?? new Date(),
        granularity
      ),
      predicted,
      lowerBound: round(Math.max(0, predicted - spread), 2),
      upperBound: round(predicted + spread, 2),
    }
  })
}

export const movingAverageForecast = (
  series: number[],
  futureDates: Date[],
  options: Pick<
    ForecastModelOptions,
    'granularity' | 'window' | 'intervalZ'
  > = { granularity: 'day' }
): Omit<ModelForecastResult, 'model'> => {
  const window = Math.max(
    1,
    Math.min(options.window ?? 3, Math.max(series.length, 1))
  )

  if (series.length === 0) {
    const zeros = futureDates.map(() => 0)
    return {
      predictions: finalizePredictions(
        zeros,
        futureDates,
        options.granularity,
        [],
        options.intervalZ
      ),
      residuals: [],
      scalarPredictions: zeros,
    }
  }

  const residuals: number[] = []
  const history = [...series]

  for (let index = 0; index < history.length; index += 1) {
    if (index >= window) {
      const average =
        history
          .slice(index - window, index)
          .reduce((sum, value) => sum + value, 0) / window
      residuals.push(history[index] - average)
    }
  }

  const working = [...series]
  const values: number[] = []

  for (let index = 0; index < futureDates.length; index += 1) {
    const slice = working.slice(Math.max(0, working.length - window))
    const average =
      slice.reduce((sum, value) => sum + value, 0) /
      Math.max(slice.length, 1)
    values.push(average)
    working.push(average)
  }

  return {
    predictions: finalizePredictions(
      values,
      futureDates,
      options.granularity,
      residuals,
      options.intervalZ
    ),
    residuals,
    scalarPredictions: values,
  }
}

export const exponentialSmoothingForecast = (
  series: number[],
  futureDates: Date[],
  options: Pick<
    ForecastModelOptions,
    'granularity' | 'alpha' | 'beta' | 'intervalZ'
  > = { granularity: 'day' }
): Omit<ModelForecastResult, 'model'> => {
  const alpha = options.alpha ?? 0.4
  const beta = options.beta ?? 0.2

  if (series.length === 0) {
    const zeros = futureDates.map(() => 0)
    return {
      predictions: finalizePredictions(
        zeros,
        futureDates,
        options.granularity,
        [],
        options.intervalZ
      ),
      residuals: [],
      scalarPredictions: zeros,
    }
  }

  if (series.length === 1) {
    const value = Math.max(0, series[0])
    const values = futureDates.map(() => value)
    return {
      predictions: finalizePredictions(
        values,
        futureDates,
        options.granularity,
        [],
        options.intervalZ
      ),
      residuals: [],
      scalarPredictions: values,
    }
  }

  let level = series[0]
  let trend = series[1] - series[0]
  const residuals: number[] = []

  for (let index = 1; index < series.length; index += 1) {
    const predicted = Math.max(0, level + trend)
    residuals.push(series[index] - predicted)
    const newLevel = alpha * series[index] + (1 - alpha) * predicted
    const newTrend =
      beta * (newLevel - level) + (1 - beta) * trend
    level = newLevel
    trend = newTrend
  }

  const values = futureDates.map((_date, index) =>
    Math.max(0, level + (index + 1) * trend)
  )

  return {
    predictions: finalizePredictions(
      values,
      futureDates,
      options.granularity,
      residuals,
      options.intervalZ
    ),
    residuals,
    scalarPredictions: values,
  }
}

export const seasonalNaiveForecast = (
  series: number[],
  futureDates: Date[],
  options: Pick<
    ForecastModelOptions,
    'granularity' | 'seasonLength' | 'intervalZ'
  > = { granularity: 'day' }
): Omit<ModelForecastResult, 'model'> => {
  const seasonLength = Math.max(
    1,
    options.seasonLength ?? (options.granularity === 'day' ? 7 : 12)
  )

  if (series.length <= seasonLength) {
    return movingAverageForecast(series, futureDates, options)
  }

  const residuals: number[] = []

  for (let index = seasonLength; index < series.length; index += 1) {
    residuals.push(series[index] - series[index - seasonLength])
  }

  const values = futureDates.map((_date, index) => {
    const seasonalIndex =
      series.length - seasonLength + (index % seasonLength)
    return Math.max(0, series[seasonalIndex] ?? 0)
  })

  return {
    predictions: finalizePredictions(
      values,
      futureDates,
      options.granularity,
      residuals,
      options.intervalZ
    ),
    residuals,
    scalarPredictions: values,
  }
}

export const calculateForecastMetrics = (
  actual: number[],
  predicted: number[]
): ForecastMetrics => {
  const length = Math.min(actual.length, predicted.length)

  if (length === 0) {
    return { mae: null, rmse: null, mape: null, wape: null, sampleSize: 0 }
  }

  let absoluteErrorSum = 0
  let squaredErrorSum = 0
  let percentageErrorSum = 0
  let percentageCount = 0
  let actualSum = 0
  let actualAbsoluteSum = 0

  for (let index = 0; index < length; index += 1) {
    const actualValue = Math.max(0, actual[index] ?? 0)
    const predictedValue = Math.max(0, predicted[index] ?? 0)
    const error = actualValue - predictedValue
    const absoluteError = Math.abs(error)

    absoluteErrorSum += absoluteError
    squaredErrorSum += error ** 2
    actualSum += actualValue
    actualAbsoluteSum += Math.abs(actualValue)

    if (actualValue > 0) {
      percentageErrorSum += (absoluteError / actualValue) * 100
      percentageCount += 1
    }
  }

  return {
    mae: round(absoluteErrorSum / length, 3),
    rmse: round(Math.sqrt(squaredErrorSum / length), 3),
    mape:
      percentageCount > 0
        ? round(percentageErrorSum / percentageCount, 2)
        : null,
    wape:
      actualAbsoluteSum > 0
        ? round((absoluteErrorSum / actualAbsoluteSum) * 100, 2)
        : null,
    sampleSize: length,
  }
}

const runModel = (
  model: ForecastModelName,
  series: number[],
  futureDates: Date[],
  options: ForecastModelOptions
) => {
  if (model === 'exponential_smoothing') {
    return exponentialSmoothingForecast(series, futureDates, options)
  }

  if (model === 'seasonal_naive') {
    return seasonalNaiveForecast(series, futureDates, options)
  }

  return movingAverageForecast(series, futureDates, options)
}

export const forecastSeries = (
  series: SeriesPoint[],
  model: ForecastModelName,
  options: ForecastModelOptions
): ModelForecastResult & {
  metrics: ForecastMetrics
  futureDates: Date[]
} => {
  const sorted = [...series]
    .filter(
      (point) =>
        point.periodStart instanceof Date &&
        !Number.isNaN(point.periodStart.getTime()) &&
        Number.isFinite(point.value)
    )
    .map((point) => ({
      periodStart: point.periodStart,
      value: Math.max(0, point.value),
    }))
    .sort(
      (a, b) => a.periodStart.getTime() - b.periodStart.getTime()
    )

  const values = sorted.map((point) => point.value)
  const lastDate =
    sorted[sorted.length - 1]?.periodStart ?? new Date()
  const futureDates = buildFutureDates(
    lastDate,
    options.granularity,
    options.horizon
  )

  const fitted = runModel(model, values, futureDates, options)
  const effectiveModel =
    model === 'seasonal_naive' &&
    values.length <=
      (options.seasonLength ??
        (options.granularity === 'day' ? 7 : 12))
      ? 'moving_average'
      : model

  // Backtest on a holdout tail using the same model configuration.
  let metrics: ForecastMetrics = {
    mae: null,
    rmse: null,
    mape: null,
    wape: null,
    sampleSize: 0,
  }

  if (values.length >= 4) {
    const testSize = Math.max(
      1,
      Math.min(
        options.horizon,
        Math.floor(values.length / 3),
        values.length - 2
      )
    )
    const trainPoints = sorted.slice(0, sorted.length - testSize)
    const testPoints = sorted.slice(sorted.length - testSize)
    const trainValues = trainPoints.map((point) => point.value)
    const testDates = testPoints.map((point) => point.periodStart)
    const backtest = runModel(
      effectiveModel,
      trainValues,
      testDates,
      { ...options, horizon: testSize }
    )
    metrics = calculateForecastMetrics(
      testPoints.map((point) => point.value),
      backtest.scalarPredictions
    )
  }

  return {
    model: effectiveModel,
    predictions: fitted.predictions,
    residuals: fitted.residuals,
    scalarPredictions: fitted.scalarPredictions,
    metrics,
    futureDates,
  }
}

export const chooseBestModel = (input: {
  series: SeriesPoint[]
  options: ForecastModelOptions
}): {
  model: ForecastModelName
  result: ReturnType<typeof forecastSeries>
} => {
  const values = input.series.map((point) => point.value)
  const seasonLength =
    input.options.seasonLength ??
    (input.options.granularity === 'day' ? 7 : 12)
  const candidateModels: ForecastModelName[] = [
    'moving_average',
    'exponential_smoothing',
  ]

  if (values.length > seasonLength) {
    candidateModels.push('seasonal_naive')
  }

  const candidates = candidateModels.map((model) => ({
    model,
    result: forecastSeries(input.series, model, input.options),
  }))

  const usable = candidates.filter(
    (candidate) =>
      candidate.result.metrics.sampleSize > 0 &&
      candidate.result.metrics.wape !== null
  )

  if (usable.length > 0) {
    usable.sort(
      (a, b) =>
        (a.result.metrics.wape ?? Number.MAX_SAFE_INTEGER) -
        (b.result.metrics.wape ?? Number.MAX_SAFE_INTEGER)
    )
    return usable[0]
  }

  const byMae = candidates.filter(
    (candidate) => candidate.result.metrics.mae !== null
  )

  if (byMae.length > 0) {
    byMae.sort(
      (a, b) =>
        (a.result.metrics.mae ?? Number.MAX_SAFE_INTEGER) -
        (b.result.metrics.mae ?? Number.MAX_SAFE_INTEGER)
    )
    return byMae[0]
  }

  return candidates[0]
}

export const summarizeForecastConfidence = (
  metrics: ForecastMetrics,
  historyPoints: number
): { confidence: number; label: 'low' | 'medium' | 'high' } => {
  if (
    historyPoints < 4 ||
    metrics.sampleSize === 0 ||
    metrics.wape === null
  ) {
    return { confidence: 0.3, label: 'low' }
  }

  let confidence = Math.max(0.15, Math.min(0.95, 1 - metrics.wape / 100))

  if (historyPoints >= 14) {
    confidence = Math.min(0.95, confidence + 0.05)
  }

  const roundedConfidence = round(confidence, 2)
  const label =
    roundedConfidence >= 0.75
      ? 'high'
      : roundedConfidence >= 0.5
        ? 'medium'
        : 'low'

  return { confidence: roundedConfidence, label }
}
