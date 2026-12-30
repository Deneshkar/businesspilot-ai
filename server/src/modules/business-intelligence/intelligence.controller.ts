import type { Response } from 'express'
import type { BusinessRequest } from '../../middleware/business.middleware'
import {
  BadRequestError,
  AppError,
} from '../../utils/errors'
import { getSalesAnalytics, getTopProducts, getSlowMovingProducts } from './analytics/salesAnalytics.service'
import { getInventoryIntelligence, getReorderSuggestions } from './analytics/inventoryAnalytics.service'
import { getCustomerInsights, getInactiveCustomers } from './analytics/customerAnalytics.service'
import {
  forecastProductDemand,
  getProductDemandForecasts,
  forecastMonthlySales,
  getForecastHistory,
  generateForecastsForBusiness,
} from './forecasting/forecasting.service'
import {
  generateRecommendations,
  listRecommendations,
  getRecommendationSummary,
  reviewRecommendation,
  getRecommendationById,
} from './recommendations/recommendation.service'
import {
  detectAnomaliesForBusiness,
  listAnomalies,
  acknowledgeAnomaly,
  resolveAnomaly,
} from './anomaly-detection/anomaly.service'
import {
  getBusinessIntelligenceOverview,
  generateBusinessIntelligence,
} from './business-intelligence.service'
const parseDate = (value: unknown): Date | undefined => {
  if (typeof value !== 'string' || value.length === 0) return undefined
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) throw new BadRequestError(`Invalid date: ${value}`)
  return date
}

const rangeFromQuery = (req: BusinessRequest) => ({
  period:
    typeof req.query.period === 'string'
      ? req.query.period
      : undefined,
  from: parseDate(req.query.from),
  to: parseDate(req.query.to),
})

const handle = (res: Response, error: unknown, message: string) => {
  if (error instanceof AppError) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
    })
  }
  console.error(message, error)
  return res.status(500).json({
    success: false,
    message,
  })
}

export const overview = async (req: BusinessRequest, res: Response) => {
  try {
    const data = await getBusinessIntelligenceOverview(
      req.businessId!,
      rangeFromQuery(req)
    )
    res.json({ success: true, data })
  } catch (error) {
    handle(res, error, 'Unable to retrieve business intelligence overview')
  }
}

export const sales = async (req: BusinessRequest, res: Response) => {
  try {
    res.json({
      success: true,
      data: await getSalesAnalytics(req.businessId!, rangeFromQuery(req)),
    })
  } catch (error) {
    handle(res, error, 'Unable to retrieve sales analytics')
  }
}

export const topProducts = async (req: BusinessRequest, res: Response) => {
  try {
    const limit = Number(req.query.limit ?? 5)
    res.json({
      success: true,
      data: await getTopProducts(req.businessId!, {
        ...rangeFromQuery(req),
        limit,
      }),
    })
  } catch (error) {
    handle(res, error, 'Unable to retrieve top products')
  }
}

export const slowProducts = async (req: BusinessRequest, res: Response) => {
  try {
    res.json({
      success: true,
      data: await getSlowMovingProducts(req.businessId!, rangeFromQuery(req)),
    })
  } catch (error) {
    handle(res, error, 'Unable to retrieve slow-moving products')
  }
}

export const inventory = async (req: BusinessRequest, res: Response) => {
  try {
    const page = Number(req.query.page ?? 1)
    const pageSize = Number(req.query.limit ?? 25)
    if (
      !Number.isInteger(page) ||
      page < 1 ||
      !Number.isInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 100
    ) {
      throw new BadRequestError('page must be positive and limit must be between 1 and 100')
    }
    res.json({
      success: true,
      data: await getInventoryIntelligence(req.businessId!, {
        ...rangeFromQuery(req),
        page,
        pageSize,
      }),
    })
  } catch (error) {
    handle(res, error, 'Unable to retrieve inventory intelligence')
  }
}

export const reorderSuggestions = async (req: BusinessRequest, res: Response) => {
  try {
    res.json({
      success: true,
      data: await getReorderSuggestions(req.businessId!, rangeFromQuery(req)),
    })
  } catch (error) {
    handle(res, error, 'Unable to retrieve reorder suggestions')
  }
}

export const customers = async (req: BusinessRequest, res: Response) => {
  try {
    const includeContact = req.query.includeContact === 'true'
    res.json({
      success: true,
      data: await getCustomerInsights(req.businessId!, {
        includeContact,
      }),
    })
  } catch (error) {
    handle(res, error, 'Unable to retrieve customer insights')
  }
}

export const inactiveCustomers = async (req: BusinessRequest, res: Response) => {
  try {
    res.json({
      success: true,
      data: await getInactiveCustomers(req.businessId!, {
        includeContact: req.query.includeContact === 'true',
      }),
    })
  } catch (error) {
    handle(res, error, 'Unable to retrieve inactive customers')
  }
}

export const productForecast = async (req: BusinessRequest, res: Response) => {
  try {
    const productId = typeof req.query.productId === 'string'
      ? req.query.productId
      : undefined
    const data = await forecastProductDemand(req.businessId!, {
      productId,
      horizon: req.query.horizon ? Number(req.query.horizon) : undefined,
      granularity:
        req.query.granularity === 'month' ? 'month' : 'day',
      limit: req.query.limit ? Number(req.query.limit) : undefined,
      store: req.query.store !== 'false',
      userId: req.userId,
    })
    res.json({ success: true, data })
  } catch (error) {
    handle(res, error, 'Unable to generate product demand forecast')
  }
}

export const productForecasts = async (req: BusinessRequest, res: Response) => {
  try {
    const data = await getProductDemandForecasts(req.businessId!, {
      horizon: req.query.horizon ? Number(req.query.horizon) : undefined,
      granularity:
        req.query.granularity === 'month' ? 'month' : 'day',
      limit: req.query.limit ? Number(req.query.limit) : undefined,
      store: req.query.store !== 'false',
      userId: req.userId,
    })
    res.json({ success: true, data })
  } catch (error) {
    handle(res, error, 'Unable to retrieve product forecasts')
  }
}

export const monthlyForecast = async (req: BusinessRequest, res: Response) => {
  try {
    const data = await forecastMonthlySales(req.businessId!, {
      months: req.query.months ? Number(req.query.months) : undefined,
      store: req.query.store !== 'false',
      userId: req.userId,
    })
    res.json({ success: true, data })
  } catch (error) {
    handle(res, error, 'Unable to generate monthly sales forecast')
  }
}

export const forecastHistory = async (req: BusinessRequest, res: Response) => {
  try {
    const scope =
      req.query.scope === 'product_demand' ||
      req.query.scope === 'monthly_sales'
        ? req.query.scope
        : undefined
    const data = await getForecastHistory(req.businessId!, {
      scope,
      productId:
        typeof req.query.productId === 'string'
          ? req.query.productId
          : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    })
    res.json({ success: true, data })
  } catch (error) {
    handle(res, error, 'Unable to retrieve forecast history')
  }
}

export const generateForecasts = async (req: BusinessRequest, res: Response) => {
  try {
    const data = await generateForecastsForBusiness(req.businessId!, {
      userId: req.userId,
    })
    res.json({ success: true, data })
  } catch (error) {
    handle(res, error, 'Unable to generate forecasts')
  }
}

export const recommendations = async (req: BusinessRequest, res: Response) => {
  try {
    const status = typeof req.query.status === 'string'
      ? req.query.status
      : undefined
    if (
      status &&
      !['open', 'accepted', 'rejected', 'dismissed'].includes(status)
    ) {
      throw new BadRequestError('Invalid recommendation status')
    }
    const data = await listRecommendations(req.businessId!, {
      status: status as
        | 'open'
        | 'accepted'
        | 'rejected'
        | 'dismissed'
        | undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    })
    res.json({ success: true, data: { count: data.length, recommendations: data } })
  } catch (error) {
    handle(res, error, 'Unable to retrieve recommendations')
  }
}

export const recommendationSummary = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    res.json({
      success: true,
      data: await getRecommendationSummary(req.businessId!),
    })
  } catch (error) {
    handle(res, error, 'Unable to retrieve recommendation summary')
  }
}

export const generateRecommendationsHandler = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const data = await generateRecommendations(req.businessId!, {
      ...rangeFromQuery(req),
      userId: req.userId,
    })
    res.json({ success: true, data })
  } catch (error) {
    handle(res, error, 'Unable to generate recommendations')
  }
}

export const recommendationById = async (req: BusinessRequest, res: Response) => {
  try {
    const data = await getRecommendationById(
      req.businessId!,
      String(req.params.id)
    )
    res.json({ success: true, data })
  } catch (error) {
    handle(res, error, 'Unable to retrieve recommendation')
  }
}

export const reviewRecommendationHandler = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const body = req.body as { status?: unknown; note?: unknown }
    if (
      body.status !== 'accepted' &&
      body.status !== 'rejected' &&
      body.status !== 'dismissed'
    ) {
      throw new BadRequestError(
        'status must be accepted, rejected or dismissed'
      )
    }
    const data = await reviewRecommendation(
      req.businessId!,
      String(req.params.id),
      req.userId!,
      {
        status: body.status,
        note: typeof body.note === 'string' ? body.note : undefined,
      }
    )
    res.json({ success: true, data })
  } catch (error) {
    handle(res, error, 'Unable to review recommendation')
  }
}

export const anomalies = async (req: BusinessRequest, res: Response) => {
  try {
    const data = await listAnomalies(req.businessId!, {
      status:
        req.query.status === 'active' ||
        req.query.status === 'acknowledged' ||
        req.query.status === 'resolved'
          ? req.query.status
          : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    })
    res.json({ success: true, data })
  } catch (error) {
    handle(res, error, 'Unable to retrieve anomalies')
  }
}

export const detectAnomalies = async (req: BusinessRequest, res: Response) => {
  try {
    const data = await detectAnomaliesForBusiness(
      req.businessId!,
      rangeFromQuery(req)
    )
    res.json({ success: true, data })
  } catch (error) {
    handle(res, error, 'Unable to detect anomalies')
  }
}

export const acknowledge = async (req: BusinessRequest, res: Response) => {
  try {
    const data = await acknowledgeAnomaly(
      req.businessId!,
      String(req.params.id),
      req.userId!
    )
    res.json({ success: true, data })
  } catch (error) {
    handle(res, error, 'Unable to acknowledge anomaly')
  }
}

export const resolve = async (req: BusinessRequest, res: Response) => {
  try {
    const data = await resolveAnomaly(
      req.businessId!,
      String(req.params.id),
      req.userId!
    )
    res.json({ success: true, data })
  } catch (error) {
    handle(res, error, 'Unable to resolve anomaly')
  }
}

export const generateAll = async (req: BusinessRequest, res: Response) => {
  try {
    const data = await generateBusinessIntelligence(req.businessId!, {
      ...rangeFromQuery(req),
      userId: req.userId,
    })
    res.json({ success: true, data })
  } catch (error) {
    handle(res, error, 'Unable to generate business intelligence')
  }
}
