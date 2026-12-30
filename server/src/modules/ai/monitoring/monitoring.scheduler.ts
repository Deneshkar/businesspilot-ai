import { runAllMonitoring } from './monitoring.service'

let timer: NodeJS.Timeout | null = null

export const getMonitoringIntervalMs = (): number => {
  const raw = process.env.MONITORING_INTERVAL_MINUTES
  const minutes = raw ? Number(raw) : Number.NaN

  if (!Number.isFinite(minutes) || minutes <= 0) {
    return 0
  }

  return Math.floor(minutes * 60 * 1000)
}

export const startMonitoringScheduler = (): NodeJS.Timeout | null => {
  if (timer) {
    return timer
  }

  const intervalMs = getMonitoringIntervalMs()

  if (intervalMs <= 0) {
    return null
  }

  timer = setInterval(() => {
    void runAllMonitoring().catch((error) => {
      console.error('Monitoring scheduler error:', error)
    })
  }, intervalMs)

  if (typeof timer.unref === 'function') {
    timer.unref()
  }

  return timer
}

export const stopMonitoringScheduler = (): void => {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}
