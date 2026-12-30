import {
  Queue,
  Worker,
  type JobsOptions,
  type RepeatOptions,
} from 'bullmq'
import Business from '../../../models/Business'
import ForecastJobExecution from '../../../models/ForecastJobExecution'
import {
  forecastMonthlySales,
  evaluateForecastsForBusiness,
  getProductDemandForecasts,
} from './forecasting.service'

export type ForecastJobType =
  | 'product_demand'
  | 'monthly_revenue'
  | 'accuracy_evaluation'

type ForecastJobData = {
  type: ForecastJobType | 'sync_businesses'
  businessId?: string
}

interface ScheduleQueue {
  upsertJobScheduler(
    schedulerId: string,
    repeatOptions: Omit<RepeatOptions, 'key'>,
    jobTemplate: {
      name: string
      data: ForecastJobData
      opts?: JobsOptions
    }
  ): Promise<unknown>
}

const QUEUE_NAME = 'business-intelligence-forecasting'
const PRODUCT_DEMAND_CRON = '0 2 * * *'
const MONTHLY_REVENUE_CRON = '0 3 1 * *'
const ACCURACY_EVALUATION_CRON = '0 4 * * *'
const BUSINESS_SYNC_CRON = '*/15 * * * *'

const retryOptions: Pick<JobsOptions, 'attempts' | 'backoff'> = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 60_000 },
}

export const registerForecastSchedules = async (
  queue: ScheduleQueue,
  businessIds: string[]
): Promise<void> => {
  await queue.upsertJobScheduler(
    'bi-forecast-business-sync',
    { pattern: BUSINESS_SYNC_CRON, tz: 'UTC' },
    {
      name: 'sync_businesses',
      data: { type: 'sync_businesses' },
      opts: retryOptions,
    }
  )

  const jobs: Array<{
    type: ForecastJobType
    pattern: string
  }> = [
    { type: 'product_demand', pattern: PRODUCT_DEMAND_CRON },
    { type: 'monthly_revenue', pattern: MONTHLY_REVENUE_CRON },
    { type: 'accuracy_evaluation', pattern: ACCURACY_EVALUATION_CRON },
  ]

  for (const businessId of businessIds) {
    for (const scheduled of jobs) {
      await queue.upsertJobScheduler(
        `bi-${scheduled.type}-${businessId}`,
        { pattern: scheduled.pattern, tz: 'UTC' },
        {
          name: scheduled.type,
          data: { type: scheduled.type, businessId },
          opts: retryOptions,
        }
      )
    }
  }
}

const summarizeForecastRun = async (
  type: ForecastJobType,
  businessId: string
): Promise<Record<string, unknown>> => {
  if (type === 'product_demand') {
    const result = await getProductDemandForecasts(businessId, {
      horizon: 30,
      granularity: 'day',
      limit: 20,
      store: true,
    })
    return {
      forecastCount: result.count,
      insufficientDataCount: result.forecasts.filter(
        (forecast) => forecast.status === 'insufficient_data'
      ).length,
    }
  }

  if (type === 'monthly_revenue') {
    const forecast = await forecastMonthlySales(businessId, {
      months: 3,
      store: true,
    })
    return {
      forecastId: forecast.forecastId,
      status: forecast.status,
      historyPoints: forecast.historyPoints,
    }
  }

  return evaluateForecastsForBusiness(businessId, { limit: 100 })
}

export const executeForecastJob = async (
  type: ForecastJobType,
  businessId: string,
  queueJobId: string
): Promise<Record<string, unknown>> => {
  const priorExecution = await ForecastJobExecution.findOne({
    businessId,
    queueJobId,
  }).lean()
  if (
    priorExecution?.status === 'completed' &&
    priorExecution.resultSummary &&
    typeof priorExecution.resultSummary === 'object' &&
    !Array.isArray(priorExecution.resultSummary)
  ) {
    return priorExecution.resultSummary as Record<string, unknown>
  }

  const startedAt = new Date()
  await ForecastJobExecution.findOneAndUpdate(
    { businessId, queueJobId },
    {
      $set: {
        type,
        status: 'running',
        startedAt,
        finishedAt: null,
        durationMs: null,
        lastError: null,
      },
      $setOnInsert: { businessId, queueJobId },
      $inc: { attempts: 1 },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  )

  try {
    const resultSummary = await summarizeForecastRun(type, businessId)
    const finishedAt = new Date()
    await ForecastJobExecution.updateOne(
      { businessId, queueJobId },
      {
        $set: {
          status: 'completed',
          finishedAt,
          durationMs: finishedAt.getTime() - startedAt.getTime(),
          resultSummary,
          lastError: null,
        },
      }
    )
    return resultSummary
  } catch (error) {
    const finishedAt = new Date()
    const lastError =
      error instanceof Error ? error.message : 'Unknown forecast job failure'
    await ForecastJobExecution.updateOne(
      { businessId, queueJobId },
      {
        $set: {
          status: 'failed',
          finishedAt,
          durationMs: finishedAt.getTime() - startedAt.getTime(),
          lastError: lastError.slice(0, 1000),
        },
      }
    )
    throw error
  }
}

const parseRedisConnection = (redisUrl: string) => {
  const url = new URL(redisUrl)
  if (url.protocol !== 'redis:' && url.protocol !== 'rediss:') {
    throw new Error('REDIS_URL must use the redis:// or rediss:// protocol')
  }
  const database = url.pathname.length > 1 ? Number(url.pathname.slice(1)) : 0
  if (!Number.isInteger(database) || database < 0) {
    throw new Error('REDIS_URL must contain a valid Redis database number')
  }
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    username: url.username ? decodeURIComponent(url.username) : undefined,
    password: url.password ? decodeURIComponent(url.password) : undefined,
    db: database,
    ...(url.protocol === 'rediss:' ? { tls: {} } : {}),
    maxRetriesPerRequest: null,
  }
}

let queue: Queue<ForecastJobData> | null = null
let worker: Worker<ForecastJobData, unknown> | null = null

const syncBusinessSchedules = async (
  scheduledQueue: ScheduleQueue
): Promise<void> => {
  const businesses = await Business.find().select('_id').lean()
  await registerForecastSchedules(
    scheduledQueue,
    businesses.map((business) => String(business._id))
  )
}

export const startForecastScheduler = async (): Promise<boolean> => {
  if (worker) return true

  const redisUrl = process.env.REDIS_URL
  if (!redisUrl) {
    console.warn('Forecast scheduler disabled: REDIS_URL is not configured')
    return false
  }

  const connection = parseRedisConnection(redisUrl)
  const scheduledQueue = new Queue<ForecastJobData>(QUEUE_NAME, { connection })
  const scheduledWorker = new Worker<ForecastJobData, unknown>(
    QUEUE_NAME,
    async (job) => {
      if (job.data.type === 'sync_businesses') {
        await syncBusinessSchedules(scheduledQueue)
        return { synchronized: true }
      }
      if (!job.data.businessId) {
        throw new Error('Forecast job is missing its business ID')
      }
      if (!job.id) {
        throw new Error('Forecast job is missing its queue ID')
      }
      return executeForecastJob(job.data.type, job.data.businessId, job.id)
    },
    { connection, concurrency: 3 }
  )

  scheduledWorker.on('error', (error) => {
    console.error('Forecast scheduler worker error:', error)
  })
  scheduledWorker.on('failed', (job, error) => {
    console.error(
      `Forecast job ${job?.id ?? 'unknown'} failed (attempt ${job?.attemptsMade ?? 0}):`,
      error
    )
  })

  queue = scheduledQueue
  worker = scheduledWorker
  try {
    await syncBusinessSchedules(scheduledQueue)
  } catch (error) {
    await stopForecastScheduler()
    throw error
  }
  return true
}

export const stopForecastScheduler = async (): Promise<void> => {
  const activeWorker = worker
  const activeQueue = queue
  worker = null
  queue = null
  await activeWorker?.close()
  await activeQueue?.close()
}

export const forecastSchedulePatterns = {
  productDemand: PRODUCT_DEMAND_CRON,
  monthlyRevenue: MONTHLY_REVENUE_CRON,
  accuracyEvaluation: ACCURACY_EVALUATION_CRON,
  businessSync: BUSINESS_SYNC_CRON,
}
