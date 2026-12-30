import type {
  AnomalySeverity,
  AnomalyType,
} from '../../../models/BusinessAnomaly'

export interface AnomalyCandidate {
  type: AnomalyType
  severity: AnomalySeverity
  title: string
  message: string
  explanation: string
  recommendedAction: string
  evidence: Record<string, unknown>
  deduplicationKey: string
  entityType?: string
  entityId?: string
  entityName?: string
}

export interface SeriesPoint {
  periodStart: Date
  value: number
}

export const round = (value: number, digits = 2): number => {
  if (!Number.isFinite(value)) return 0
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

export const mean = (values: number[]): number =>
  values.length === 0
    ? 0
    : values.reduce((sum, value) => sum + value, 0) / values.length

export const standardDeviation = (values: number[]): number => {
  if (values.length === 0) return 0
  const average = mean(values)
  const variance =
    values.reduce((sum, value) => sum + (value - average) ** 2, 0) /
    values.length
  return Math.sqrt(variance)
}

export const zScore = (value: number, values: number[]): number => {
  const deviation = standardDeviation(values)
  return deviation === 0 ? 0 : (value - mean(values)) / deviation
}

export const percentileChange = (
  current: number,
  baseline: number
): { changePercent: number | null; direction: 'increase' | 'decrease' | 'unchanged' } => {
  if (!Number.isFinite(current) || !Number.isFinite(baseline)) {
    return { changePercent: null, direction: 'unchanged' }
  }
  if (baseline === 0) {
    return {
      changePercent: current === 0 ? 0 : null,
      direction: current > 0 ? 'increase' : 'unchanged',
    }
  }
  const changePercent = round(((current - baseline) / Math.abs(baseline)) * 100)
  return {
    changePercent,
    direction:
      changePercent > 0
        ? 'increase'
        : changePercent < 0
          ? 'decrease'
          : 'unchanged',
  }
}

const severityForChange = (
  changePercent: number,
  thresholds: { critical: number; high: number; medium: number }
): AnomalySeverity => {
  const absolute = Math.abs(changePercent)
  if (absolute >= thresholds.critical) return 'critical'
  if (absolute >= thresholds.high) return 'high'
  if (absolute >= thresholds.medium) return 'medium'
  return 'low'
}

const cleanSeries = (series: SeriesPoint[]): SeriesPoint[] =>
  [...series]
    .filter(
      (point) =>
        point.periodStart instanceof Date &&
        !Number.isNaN(point.periodStart.getTime()) &&
        Number.isFinite(point.value)
    )
    .sort((a, b) => a.periodStart.getTime() - b.periodStart.getTime())

const isRecentSignificantChange = (
  series: SeriesPoint[],
  baselineWindow: number,
  zThreshold: number,
  changeThresholdPercent: number
): null | {
  current: SeriesPoint
  baselineMean: number
  z: number | null
  change: number
} => {
  const sorted = cleanSeries(series)
  if (sorted.length < baselineWindow + 1) return null

  const baseline = sorted.slice(sorted.length - baselineWindow - 1, -1)
  const current = sorted[sorted.length - 1]
  const baselineValues = baseline.map((point) => point.value)
  const baselineMean = mean(baselineValues)
  const deviation = standardDeviation(baselineValues)
  const z = zScore(current.value, baselineValues)
  const change = percentileChange(current.value, baselineMean)
  const exceedsZThreshold =
    deviation === 0
      ? current.value !== baselineMean
      : Math.abs(z) >= zThreshold

  if (
    change.changePercent === null ||
    !exceedsZThreshold ||
    Math.abs(change.changePercent) < changeThresholdPercent
  ) {
    return null
  }

  return {
    current,
    baselineMean,
    z: deviation === 0 ? null : z,
    change: change.changePercent,
  }
}

export const detectUnusualSales = (
  series: SeriesPoint[],
  options: {
    baselineWindow?: number
    zThreshold?: number
    changeThresholdPercent?: number
  } = {}
): AnomalyCandidate[] => {
  const baselineWindow = options.baselineWindow ?? 7
  const zThreshold = options.zThreshold ?? 1.5
  const changeThresholdPercent = options.changeThresholdPercent ?? 30
  const result = isRecentSignificantChange(
    series,
    baselineWindow,
    zThreshold,
    changeThresholdPercent
  )
  if (!result) return []

  const direction = result.change > 0 ? 'spike' : 'drop'
  const label = result.current.periodStart.toLocaleDateString('en-US', {
    timeZone: 'UTC',
  })
  return [{
    type: direction === 'spike' ? 'sales_spike' : 'sales_drop',
    severity: severityForChange(result.change, {
      critical: 75,
      high: 50,
      medium: changeThresholdPercent,
    }),
    title: `Unusual sales ${direction} detected`,
    message: `Non-cancelled order value on ${label} was ${round(result.current.value)} LKR, ${Math.abs(result.change)}% ${direction === 'spike' ? 'higher' : 'lower'} than the ${baselineWindow}-day baseline average of ${round(result.baselineMean)} LKR.`,
    explanation: 'This is a statistical review alert based on recent non-cancelled order values. It does not prove an operational error or misconduct.',
    recommendedAction: 'Review the day for refunds, cancellations or unusually high or low order activity.',
    evidence: {
      'Period': label,
      'Order value': `${round(result.current.value)} LKR`,
      'Baseline average': `${round(result.baselineMean)} LKR`,
      'Change percent': `${result.change}%`,
      'Z-score':
        result.z === null
          ? 'Undefined (constant baseline)'
          : round(result.z, 2),
    },
    deduplicationKey: `sales-${direction}:${label}`,
  }]
}

export const detectUnusualPayments = (
  series: SeriesPoint[],
  options: {
    baselineWindow?: number
    zThreshold?: number
    changeThresholdPercent?: number
  } = {}
): AnomalyCandidate[] => {
  const baselineWindow = options.baselineWindow ?? 7
  const zThreshold = options.zThreshold ?? 1.5
  const changeThresholdPercent = options.changeThresholdPercent ?? 40
  const result = isRecentSignificantChange(
    series,
    baselineWindow,
    zThreshold,
    changeThresholdPercent
  )
  if (!result) return []

  const direction = result.change > 0 ? 'spike' : 'drop'
  const label = result.current.periodStart.toLocaleDateString('en-US', {
    timeZone: 'UTC',
  })
  return [{
    type: 'payment_unusual',
    severity: severityForChange(result.change, {
      critical: 100,
      high: 60,
      medium: changeThresholdPercent,
    }),
    title: `Unusual payment pattern: ${direction} detected`,
    message: `Collected payments on ${label} were ${round(result.current.value)} LKR, ${Math.abs(result.change)}% ${direction === 'spike' ? 'higher' : 'lower'} than the ${baselineWindow}-day baseline average.`,
    explanation: 'This review alert compares actual collected payments with recent history. It does not accuse an employee or customer of misconduct.',
    recommendedAction: 'Review the collected payments and payment records for completeness and expected timing.',
    evidence: {
      'Period': label,
      'Collected payments': `${round(result.current.value)} LKR`,
      'Baseline average': `${round(result.baselineMean)} LKR`,
      'Change percent': `${result.change}%`,
      'Z-score':
        result.z === null
          ? 'Undefined (constant baseline)'
          : round(result.z, 2),
    },
    deduplicationKey: `payment-unusual:${label}:${direction}`,
  }]
}

export const detectUnusualOrderActivity = (
  series: SeriesPoint[],
  options: {
    baselineWindow?: number
    zThreshold?: number
    changeThresholdPercent?: number
  } = {}
): AnomalyCandidate[] => {
  const baselineWindow = options.baselineWindow ?? 7
  const zThreshold = options.zThreshold ?? 1.5
  const changeThresholdPercent = options.changeThresholdPercent ?? 40
  const result = isRecentSignificantChange(
    series,
    baselineWindow,
    zThreshold,
    changeThresholdPercent
  )
  if (!result) return []

  const direction = result.change > 0 ? 'spike' : 'drop'
  const label = result.current.periodStart.toLocaleDateString('en-US', {
    timeZone: 'UTC',
  })
  return [{
    type: 'order_activity',
    severity: severityForChange(result.change, {
      critical: 100,
      high: 60,
      medium: changeThresholdPercent,
    }),
    title: `Unusual order activity: ${direction} detected`,
    message: `${round(result.current.value)} non-cancelled order(s) were recorded on ${label}, ${Math.abs(result.change)}% ${direction === 'spike' ? 'higher' : 'lower'} than the ${baselineWindow}-day baseline average.`,
    explanation: 'The alert identifies a large statistical change in order volume and should be reviewed rather than treated as confirmed fraud or a failure.',
    recommendedAction: 'Review order creation and cancellation patterns for the period.',
    evidence: {
      'Period': label,
      'Order count': round(result.current.value),
      'Baseline average': round(result.baselineMean),
      'Change percent': `${result.change}%`,
      'Z-score':
        result.z === null
          ? 'Undefined (constant baseline)'
          : round(result.z, 2),
    },
    deduplicationKey: `order-activity:${label}:${direction}`,
  }]
}

export const detectAbnormalInventoryMovements = (
  movements: Array<{
    productId: string
    productName?: string
    movementCount: number
    stockoutEvents: number
    netChange: number
  }>,
  baselineMovements: Array<{
    productId: string
    movementCount: number
    stockoutEvents: number
  }>,
  options: {
    zThreshold?: number
    changeThresholdPercent?: number
    periodKey?: string
  } = {}
): AnomalyCandidate[] => {
  const zThreshold = options.zThreshold ?? 1.5
  const changeThresholdPercent = options.changeThresholdPercent ?? 50
  const baselineByProduct = new Map(
    baselineMovements.map((item) => [item.productId, item])
  )
  const baselineVolumes = baselineMovements.map((item) => item.movementCount)
  const baselineMeanVolume = mean(baselineVolumes)
  const baselineDeviation = standardDeviation(baselineVolumes)
  const candidates: AnomalyCandidate[] = []

  for (const movement of movements) {
    const baselineVolume =
      baselineByProduct.get(movement.productId)?.movementCount ??
      baselineMeanVolume
    const z = zScore(movement.movementCount, baselineVolumes)
    const change = percentileChange(movement.movementCount, baselineVolume)
    const exceedsZThreshold =
      baselineDeviation === 0
        ? movement.movementCount !== baselineMeanVolume
        : Math.abs(z) >= zThreshold
    if (
      change.changePercent === null ||
      !exceedsZThreshold ||
      Math.abs(change.changePercent) < changeThresholdPercent
    ) {
      continue
    }

    const direction =
      movement.movementCount > baselineVolume ? 'spike' : 'drop'
    candidates.push({
      type: 'inventory_movement',
      severity: severityForChange(change.changePercent, {
        critical: 100,
        high: 60,
        medium: changeThresholdPercent,
      }),
      title: `Abnormal inventory movement for ${movement.productName ?? movement.productId}`,
      message: `${movement.productName ?? movement.productId} had ${movement.movementCount} stock movement(s), ${Math.abs(change.changePercent)}% ${direction === 'spike' ? 'higher' : 'lower'} than its baseline. Stockout events: ${movement.stockoutEvents}.`,
      explanation: 'This rule compares recent stock-movement volume with history. It may indicate receiving, adjustment or demand changes.',
      recommendedAction: 'Review recent stock movements and adjustments for authorization and accuracy.',
      evidence: {
        'Product': movement.productName ?? movement.productId,
        'Movement count': movement.movementCount,
        'Baseline movement count': baselineVolume,
        'Change percent': `${change.changePercent}%`,
        'Z-score':
          baselineDeviation === 0
            ? 'Undefined (constant baseline)'
            : round(z, 2),
        'Stockout events': movement.stockoutEvents,
      },
      deduplicationKey: `inventory-movement:${movement.productId}:${direction}:${options.periodKey ?? new Date().toISOString().slice(0, 10)}`,
      entityType: 'product',
      entityId: movement.productId,
      entityName: movement.productName,
    })
  }

  return candidates
}
