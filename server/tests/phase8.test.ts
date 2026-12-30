import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import mongoose from 'mongoose'
import request from 'supertest'
import { MongoMemoryReplSet } from 'mongodb-memory-server'

import app from '../src/app'
import Business from '../src/models/Business'
import BusinessAnomaly from '../src/models/BusinessAnomaly'
import BusinessRecommendation from '../src/models/BusinessRecommendation'
import Customer from '../src/models/Customer'
import ForecastJobExecution from '../src/models/ForecastJobExecution'
import Membership from '../src/models/Membership'
import Order from '../src/models/Order'
import Product from '../src/models/Product'
import SalesForecast from '../src/models/SalesForecast'
import User from '../src/models/User'
import { analyzeProductInventory } from '../src/modules/business-intelligence/analytics/inventoryAnalytics.service'
import { getSalesAnalytics } from '../src/modules/business-intelligence/analytics/salesAnalytics.service'
import { getRfmSegment, getCustomerInsights } from '../src/modules/business-intelligence/analytics/customerAnalytics.service'
import {
  chooseBestModel,
  calculateForecastMetrics,
  forecastSeries,
  summarizeForecastConfidence,
} from '../src/modules/business-intelligence/forecasting/forecasting.models'
import {
  forecastProductDemand,
  forecastMonthlySales,
  evaluateStoredForecast,
} from '../src/modules/business-intelligence/forecasting/forecasting.service'
import {
  executeForecastJob,
  forecastSchedulePatterns,
  registerForecastSchedules,
  startForecastScheduler,
} from '../src/modules/business-intelligence/forecasting/forecast.scheduler'
import { generateRecommendations, reviewRecommendation } from '../src/modules/business-intelligence/recommendations/recommendation.service'
import {
  acknowledgeAnomaly,
  detectAnomaliesForBusiness,
  resolveAnomaly,
} from '../src/modules/business-intelligence/anomaly-detection/anomaly.service'
import {
  detectAbnormalInventoryMovements,
  detectUnusualSales,
} from '../src/modules/business-intelligence/anomaly-detection/anomaly.rules'
import { executeBusinessTool } from '../src/modules/ai/tools'
import { getBusinessIntelligenceOverview } from '../src/modules/business-intelligence/business-intelligence.service'
import { generateAccessToken } from '../src/utils/token'
import type { Permission, Role } from '../src/config/permissions'

let replSet: MongoMemoryReplSet

const oid = () => new mongoose.Types.ObjectId().toString()

const createActor = async (
  role: Role,
  permissions?: { granted?: Permission[]; revoked?: Permission[] }
) => {
  const owner = await User.create({
    name: 'BI Test Owner',
    email: `owner-${oid()}@test.com`,
    passwordHash: 'test-password-hash',
  })
  const business = await Business.create({
    name: `BI Test Business ${oid()}`,
    businessType: 'electronics_retail',
    ownerId: owner._id,
  })
  const user =
    role === 'owner'
      ? owner
      : await User.create({
          name: `BI Test ${role}`,
          email: `${role}-${oid()}@test.com`,
          passwordHash: 'test-password-hash',
        })

  await Membership.create({
    userId: user._id,
    businessId: business._id,
    role,
    status: 'active',
    permissionOverrides: {
      granted: permissions?.granted ?? [],
      revoked: permissions?.revoked ?? [],
    },
  })

  return {
    userId: user._id.toString(),
    businessId: business._id.toString(),
    token: generateAccessToken(user._id.toString()),
  }
}

const createProduct = async (
  businessId: string,
  overrides: Record<string, unknown> = {}
) =>
  Product.create({
    businessId,
    name: 'BI Test Product',
    sku: `BI-${oid()}`,
    category: 'General',
    purchasePrice: 40,
    sellingPrice: 100,
    quantity: 20,
    lowStockThreshold: 5,
    ...overrides,
  })

const createCustomer = async (businessId: string) =>
  Customer.create({
    businessId,
    name: 'BI Test Customer',
    email: `customer-${oid()}@test.com`,
    phone: '0771234567',
  })

const createOrder = async (input: {
  businessId: string
  userId: string
  customerId: string
  productId: string
  productName?: string
  quantity?: number
  amount?: number
  createdAt: Date
  paidAt?: Date
  status?: 'pending' | 'confirmed' | 'completed' | 'cancelled'
}) => {
  const quantity = input.quantity ?? 1
  const amount = input.amount ?? quantity * 100
  return Order.create({
    businessId: input.businessId,
    customerId: input.customerId,
    orderNumber: `BI-${oid()}`,
    items: [{
      productId: input.productId,
      productName: input.productName ?? 'BI Test Product',
      sku: `BI-${input.productId.slice(-6)}`,
      quantity,
      unitPrice: 100,
      subtotal: amount,
    }],
    totalAmount: amount,
    amountPaid: amount,
    payments: [{
      amount,
      method: 'cash',
      recordedBy: input.userId,
      paidAt: input.paidAt ?? input.createdAt,
    }],
    status: input.status ?? 'completed',
    paymentStatus: 'paid',
    createdAt: input.createdAt,
    updatedAt: input.createdAt,
  })
}

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({
    binary: { version: '6.0.14' },
    replSet: { count: 1 },
  })
  await mongoose.connect(replSet.getUri())
})

beforeEach(async () => {
  await Promise.all([
    SalesForecast.deleteMany({}),
    ForecastJobExecution.deleteMany({}),
    BusinessAnomaly.deleteMany({}),
    BusinessRecommendation.deleteMany({}),
    Order.deleteMany({}),
    Product.deleteMany({}),
    Customer.deleteMany({}),
    Membership.deleteMany({}),
    Business.deleteMany({}),
    User.deleteMany({}),
  ])
})

afterAll(async () => {
  await mongoose.disconnect()
  await replSet.stop()
})

describe('8.1 Sales analytics', () => {
  it('calculates recorded paid revenue and excludes cancelled orders', async () => {
    const actor = await createActor('owner')
    const product = await createProduct(actor.businessId)
    const customer = await createCustomer(actor.businessId)
    const from = new Date('2025-02-01T00:00:00.000Z')
    const to = new Date('2025-02-28T23:59:59.999Z')

    await createOrder({
      ...actor,
      customerId: customer.id,
      productId: product.id,
      quantity: 2,
      amount: 150,
      createdAt: new Date('2025-02-10T12:00:00.000Z'),
    })
    await createOrder({
      ...actor,
      customerId: customer.id,
      productId: product.id,
      amount: 75,
      createdAt: new Date('2025-01-15T12:00:00.000Z'),
      paidAt: new Date('2025-02-20T12:00:00.000Z'),
    })
    await createOrder({
      ...actor,
      customerId: customer.id,
      productId: product.id,
      amount: 900,
      createdAt: new Date('2025-02-12T12:00:00.000Z'),
      status: 'cancelled',
    })

    const sales = await getSalesAnalytics(actor.businessId, { from, to })
    expect(sales.summary.paidRevenue).toBe(225)
    expect(sales.summary.orderVolume).toBe(1)
    expect(sales.summary.averageOrderValue).toBe(150)
    expect(sales.summary.unitsSold).toBe(2)
    expect(sales.topProducts[0].paidRevenue).toBe(150)
  })

  it('aggregates a larger business-scoped order set and has supporting date indexes', async () => {
    const actor = await createActor('owner')
    const product = await createProduct(actor.businessId)
    const customer = await createCustomer(actor.businessId)
    const userId = new mongoose.Types.ObjectId(actor.userId)
    const businessId = new mongoose.Types.ObjectId(actor.businessId)
    const customerId = new mongoose.Types.ObjectId(customer.id)
    const productId = new mongoose.Types.ObjectId(product.id)
    const now = new Date()
    const from = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
    const orderCount = 250
    await Order.insertMany(
      Array.from({ length: orderCount }, (_, index) => {
        const createdAt = new Date(from.getTime() + index * 1000)
        return {
          businessId,
          customerId,
          orderNumber: `BULK-${index}-${oid()}`,
          items: [{
            productId,
            productName: product.name,
            sku: product.sku,
            quantity: 2,
            unitPrice: 100,
            subtotal: 200,
          }],
          totalAmount: 200,
          amountPaid: 200,
          payments: [{
            amount: 200,
            method: 'cash',
            recordedBy: userId,
            paidAt: createdAt,
          }],
          status: 'completed',
          paymentStatus: 'paid',
          createdAt,
          updatedAt: createdAt,
        }
      })
    )
    const sales = await getSalesAnalytics(actor.businessId, { from, to: now })
    expect(sales.summary).toMatchObject({
      paidRevenue: orderCount * 200,
      orderVolume: orderCount,
      unitsSold: orderCount * 2,
    })
    expect(Order.schema.indexes()).toContainEqual([
      { businessId: 1, createdAt: -1 },
      {},
    ])
    expect(Order.schema.indexes()).toContainEqual([
      { businessId: 1, 'payments.paidAt': 1 },
      {},
    ])
    expect(SalesForecast.schema.indexes()).toContainEqual([
      { businessId: 1, generatedAt: -1 },
      {},
    ])
    expect(BusinessAnomaly.schema.indexes()).toContainEqual([
      { businessId: 1, status: 1, detectedAt: -1 },
      {},
    ])
  })
})

describe('8.2 Inventory demand and business KPIs', () => {
  it('calculates inventory velocity, days remaining and reorder quantity', () => {
    const analysis = analyzeProductInventory({
      product: {
        _id: oid(),
        name: 'Fast product',
        sku: 'FAST-1',
        category: 'General',
        quantity: 10,
        lowStockThreshold: 3,
        sellingPrice: 100,
        purchasePrice: 40,
      },
      unitsSold: 30,
      revenue: 3000,
      days: 30,
      netStockChange: 0,
      stockoutEvents: 1,
      coverDays: 30,
      safetyFactor: 1.2,
    })
    expect(analysis.dailyVelocity).toBe(1)
    expect(analysis.daysOfInventoryRemaining).toBe(10)
    expect(analysis.suggestedReorderQuantity).toBe(26)
    expect(analysis.demandVsStock).toBe('stockout_risk')
    expect(analysis.classification).toBe('fast_moving')
  })

  it('calculates consolidated business KPIs from the selected date range', async () => {
    const actor = await createActor('owner')
    const product = await createProduct(actor.businessId, { quantity: 12 })
    const customer = await createCustomer(actor.businessId)
    const from = new Date(Date.now() - 24 * 60 * 60 * 1000)
    const to = new Date()
    await createOrder({
      ...actor,
      customerId: customer.id,
      productId: product.id,
      quantity: 2,
      amount: 200,
      createdAt: new Date(from.getTime() + 1000),
    })
    const overview = await getBusinessIntelligenceOverview(actor.businessId, {
      from,
      to,
    })
    expect(overview.sales.summary.paidRevenue).toBe(200)
    expect(overview.sales.summary.orderVolume).toBe(1)
    expect(overview.inventory.summary.totalUnitsInStock).toBe(12)
    expect(overview.customers.summary.averageCustomerSpend).toBe(200)
  })
})

describe('8.3 Forecasting and accuracy', () => {
  it('evaluates holdout predictions and chooses the lowest-error model', () => {
    const series = [10, 12, 14, 16, 18, 20].map((value, index) => ({
      periodStart: new Date(Date.UTC(2025, 0, index + 1)),
      value,
    }))
    const metrics = calculateForecastMetrics([10, 20], [12, 18])
    expect(metrics).toMatchObject({
      mae: 2,
      rmse: 2,
      mape: 15,
      wape: 13.33,
      sampleSize: 2,
    })

    const forecast = forecastSeries(series, 'moving_average', {
      horizon: 2,
      granularity: 'day',
    })
    expect(forecast.metrics.sampleSize).toBe(2)
    expect(forecast.predictions).toHaveLength(2)
    expect(forecast.predictions.every((point) => point.lowerBound <= point.predicted && point.predicted <= point.upperBound)).toBe(true)

    const best = chooseBestModel({
      series,
      options: { horizon: 2, granularity: 'day' },
    })
    expect(best.result.metrics.sampleSize).toBe(2)
    expect(['moving_average', 'exponential_smoothing', 'seasonal_naive']).toContain(best.model)
  })

  it('calculates forecast confidence conservatively based on history and accuracy', () => {
    const accurateMetrics = {
      mae: 2,
      rmse: 2,
      mape: 10,
      wape: 10,
      sampleSize: 3,
    }

    // One month of sales is not enough for a reliable forecast.
    expect(
      summarizeForecastConfidence(accurateMetrics, 1)
    ).toEqual({
      confidence: 0.3,
      label: 'low',
    })

    // Good backtest accuracy with sufficient history.
    expect(
      summarizeForecastConfidence(accurateMetrics, 6)
    ).toEqual({
      confidence: 0.9,
      label: 'high',
    })

    // No backtest samples means confidence must remain low.
    expect(
      summarizeForecastConfidence(
        { mae: null, rmse: null, mape: null, wape: null, sampleSize: 0 },
        12
      )
    ).toEqual({
      confidence: 0.3,
      label: 'low',
    })

    expect(
      summarizeForecastConfidence(
        { mae: 20, rmse: 20, mape: null, wape: null, sampleSize: 3 },
        12
      )
    ).toEqual({
      confidence: 0.3,
      label: 'low',
    })
  })

  it('starts monthly revenue history at the first paid month and preserves zero-sales months', async () => {
    const actor = await createActor('owner')
    const product = await createProduct(actor.businessId)
    const customer = await createCustomer(actor.businessId)

    const now = new Date()
    const firstSaleMonth = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 3, 1)
    )
    const secondSaleMonth = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)
    )

    await createOrder({
      ...actor,
      customerId: customer.id,
      productId: product.id,
      amount: 500,
      createdAt: new Date(
        Date.UTC(
          firstSaleMonth.getUTCFullYear(),
          firstSaleMonth.getUTCMonth(),
          10
        )
      ),
    })

    await createOrder({
      ...actor,
      customerId: customer.id,
      productId: product.id,
      amount: 800,
      createdAt: new Date(
        Date.UTC(
          secondSaleMonth.getUTCFullYear(),
          secondSaleMonth.getUTCMonth(),
          10
        )
      ),
    })

    const forecast = await forecastMonthlySales(actor.businessId, {
      months: 3,
      store: false,
    })

    expect(forecast.history[0].periodStart).toEqual(firstSaleMonth)
    expect(forecast.history).toHaveLength(4)
    expect(forecast.history[0].value).toBe(500)
    expect(forecast.history[1].value).toBe(0)
    expect(forecast.history[2].value).toBe(800)
  })

  it('explains conservative confidence when holdout actuals are all zero', async () => {
    const actor = await createActor('owner')
    const product = await createProduct(actor.businessId)
    const customer = await createCustomer(actor.businessId)
    const now = new Date()
    for (const monthsAgo of [7, 6, 5, 4]) {
      await createOrder({
        ...actor,
        customerId: customer.id,
        productId: product.id,
        amount: 100,
        createdAt: new Date(
          Date.UTC(
            now.getUTCFullYear(),
            now.getUTCMonth() - monthsAgo,
            10,
            12
          )
        ),
      })
    }

    const forecast = await forecastMonthlySales(actor.businessId, {
      months: 3,
      store: false,
    })
    expect(forecast.metrics.sampleSize).toBeGreaterThan(0)
    expect(forecast.metrics.wape).toBeNull()
    expect(forecast.confidenceLabel).toBe('low')
    expect(forecast.limitations).toContain(
      'Holdout periods had no positive actual values, so percentage forecast accuracy could not be measured; confidence is kept low.'
    )
  })

  it('reports insufficient history without inventing a forecast and evaluates stored holdouts', async () => {
    const actor = await createActor('owner')
    const product = await createProduct(actor.businessId)
    const empty = await forecastProductDemand(actor.businessId, {
      productId: product.id,
      horizon: 7,
      store: false,
    })
    expect(empty.status).toBe('insufficient_data')
    expect(empty.historyPoints).toBe(0)
    expect(empty.predictions.every((point) => point.predicted === 0)).toBe(true)

    const forecast = await SalesForecast.create({
      businessId: actor.businessId,
      scope: 'monthly_sales',
      metric: 'revenue',
      granularity: 'month',
      model: 'moving_average',
      horizon: 1,
      predictions: [{
        periodStart: new Date('2025-04-01T00:00:00.000Z'),
        label: 'Apr 2025',
        predicted: 100,
        lowerBound: 80,
        upperBound: 120,
      }],
      metrics: { mae: null, rmse: null, mape: null, wape: null, sampleSize: 0 },
      status: 'completed',
    })
    const customer = await createCustomer(actor.businessId)
    await createOrder({
      ...actor,
      customerId: customer.id,
      productId: product.id,
      amount: 125,
      createdAt: new Date('2025-04-04T12:00:00.000Z'),
    })
    const evaluation = await evaluateStoredForecast(
      actor.businessId,
      forecast,
      new Date('2025-05-01T00:00:00.000Z')
    )
    expect(evaluation.metrics).toMatchObject({ mae: 25, mape: 20, sampleSize: 1 })
  })
})

describe('8.3 Scheduled forecast jobs', () => {
  it('disables queue startup explicitly when Redis is not configured', async () => {
    const previousUrl = process.env.REDIS_URL
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    delete process.env.REDIS_URL
    try {
      await expect(startForecastScheduler()).resolves.toBe(false)
      expect(warning).toHaveBeenCalledWith(
        'Forecast scheduler disabled: REDIS_URL is not configured'
      )
    } finally {
      if (previousUrl === undefined) delete process.env.REDIS_URL
      else process.env.REDIS_URL = previousUrl
      warning.mockRestore()
    }
  })

  it('registers stable repeat IDs with retries and persists idempotent execution history', async () => {
    const actor = await createActor('owner')
    const calls: Array<{
      schedulerId: string
      name: string
      data: { type: string; businessId?: string }
      repeatOptions: { pattern?: string }
      options?: { attempts?: number }
    }> = []
    const queue = {
      upsertJobScheduler: async (
        schedulerId: string,
        repeatOptions: { pattern: string },
        jobTemplate: {
          name: string
          data: { type: string; businessId?: string }
          opts?: {
            attempts?: number
            backoff?: { type: string; delay: number }
          }
        }
      ) => {
        calls.push({
          schedulerId,
          name: jobTemplate.name,
          data: jobTemplate.data,
          repeatOptions,
          options: jobTemplate.opts,
        })
      },
    }

    await registerForecastSchedules(queue, [actor.businessId])
    await registerForecastSchedules(queue, [actor.businessId])
    expect(calls).toHaveLength(8)
    expect(new Set(calls.map((call) => call.schedulerId)).size).toBe(4)
    expect(calls.find((call) => call.data.type === 'product_demand'))
      .toMatchObject({
        repeatOptions: { pattern: forecastSchedulePatterns.productDemand },
        options: { attempts: 5, backoff: { type: 'exponential', delay: 60000 } },
      })
    expect(calls.find((call) => call.data.type === 'monthly_revenue')?.repeatOptions.pattern)
      .toBe(forecastSchedulePatterns.monthlyRevenue)
    expect(calls.find((call) => call.data.type === 'accuracy_evaluation')?.repeatOptions.pattern)
      .toBe(forecastSchedulePatterns.accuracyEvaluation)

    const first = await executeForecastJob(
      'monthly_revenue',
      actor.businessId,
      'forecast-monthly-test'
    )
    const second = await executeForecastJob(
      'monthly_revenue',
      actor.businessId,
      'forecast-monthly-test'
    )
    expect(second).toEqual(first)
    expect(await SalesForecast.countDocuments({
      businessId: actor.businessId,
      scope: 'monthly_sales',
    })).toBe(1)
    const execution = await ForecastJobExecution.findOne({
      businessId: actor.businessId,
      queueJobId: 'forecast-monthly-test',
    }).lean()
    expect(execution).toMatchObject({
      status: 'completed',
      attempts: 1,
      type: 'monthly_revenue',
    })

    const historicalProduct = await createProduct(actor.businessId)
    const historicalCustomer = await createCustomer(actor.businessId)
    await createOrder({
      ...actor,
      customerId: historicalCustomer.id,
      productId: historicalProduct.id,
      amount: 125,
      createdAt: new Date('2020-04-04T12:00:00.000Z'),
    })
    const historicalForecast = await SalesForecast.create({
      businessId: actor.businessId,
      scope: 'monthly_sales',
      metric: 'revenue',
      granularity: 'month',
      model: 'moving_average',
      horizon: 1,
      predictions: [{
        periodStart: new Date('2020-04-01T00:00:00.000Z'),
        label: 'Apr 2020',
        predicted: 100,
        lowerBound: 80,
        upperBound: 120,
      }],
    })
    const evaluated = await executeForecastJob(
      'accuracy_evaluation',
      actor.businessId,
      'forecast-accuracy-test'
    )
    expect(evaluated).toMatchObject({
      evaluatedForecastCount: 1,
      evaluatedPointCount: 1,
      averageMae: 25,
    })
    const persistedEvaluation = await SalesForecast.findById(historicalForecast.id).lean()
    expect(persistedEvaluation?.accuracyEvaluation).toMatchObject({
      evaluatedPoints: 1,
      metrics: { mae: 25, sampleSize: 1 },
    })
  })
})

describe('8.4 Customer RFM segmentation', () => {
  it('assigns known segments and isolates customer spending to the business', async () => {
    expect(getRfmSegment(5, 5, 5)).toBe('Champions')
    expect(getRfmSegment(1, 4, 5)).toBe("Can't Lose Them")

    const actor = await createActor('owner')
    const product = await createProduct(actor.businessId)
    const customer = await createCustomer(actor.businessId)
    const secondCustomer = await createCustomer(actor.businessId)
    const neverPurchasedCustomer = await createCustomer(actor.businessId)
    const purchasedAt = new Date()
    await createOrder({
      ...actor,
      customerId: customer.id,
      productId: product.id,
      amount: 250,
      createdAt: purchasedAt,
    })
    await createOrder({
      ...actor,
      customerId: secondCustomer.id,
      productId: product.id,
      amount: 250,
      createdAt: purchasedAt,
    })
    const insights = await getCustomerInsights(actor.businessId, {
      now: purchasedAt,
    })
    expect(insights.summary.customersWithPurchases).toBe(2)
    const purchasingCustomer = insights.customers.find(
      (item) => item.customerId === customer.id
    )
    expect(purchasingCustomer).toMatchObject({
      totalSpent: 250,
      recencyScore: 3,
      frequencyScore: 3,
      monetaryScore: 3,
      segment: 'Occasional Customers',
    })
    expect(purchasingCustomer?.email).toBeUndefined()
    expect(
      insights.customers.find(
        (item) => item.customerId === neverPurchasedCustomer.id
      )
    ).toMatchObject({
      rfmScore: '000',
      segment: 'Never Purchased',
    })
  })
})

describe('8.6 Recommendation generation and review', () => {
  it('generates evidence-backed recommendations and records accepted, rejected and dismissed actions', async () => {
    const actor = await createActor('owner')
    const product = await createProduct(actor.businessId, { quantity: 0 })
    const generated = await generateRecommendations(actor.businessId, {
      from: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      to: new Date(),
    })
    expect(generated.count).toBeGreaterThan(0)
    expect(generated.recommendations[0].confidence).toBeGreaterThanOrEqual(0)
    expect(generated.recommendations[0].evidence.length).toBeGreaterThan(0)

    const statuses = ['accepted', 'rejected', 'dismissed'] as const
    for (const status of statuses) {
      const recommendation = await BusinessRecommendation.create({
        businessId: actor.businessId,
        type: 'inventory',
        title: `Review ${status}`,
        description: 'Evidence-backed fixture',
        suggestedAction: 'Review the product',
        deduplicationKey: `${status}-${oid()}`,
        relatedProductId: product.id,
      })
      const reviewed = await reviewRecommendation(
        actor.businessId,
        recommendation.id,
        actor.userId,
        { status, note: `Recorded ${status}` }
      )
      expect(reviewed.status).toBe(status)
      expect(reviewed.reviewedBy.toString()).toBe(actor.userId)
      expect(reviewed.reviewNote).toBe(`Recorded ${status}`)
    }
  })
})

describe('8.7 Anomaly detection and actions', () => {
  it('detects changes against a constant baseline and separates sales from payment anomalies', async () => {
    const salesSeries = Array.from({ length: 8 }, (_, index) => ({
      periodStart: new Date(Date.UTC(2025, 0, index + 1)),
      value: index === 7 ? 150 : 100,
    }))
    const flatBaselineAnomalies = detectUnusualSales(salesSeries)
    expect(flatBaselineAnomalies).toHaveLength(1)
    expect(flatBaselineAnomalies[0].evidence['Z-score'])
      .toBe('Undefined (constant baseline)')

    const actor = await createActor('owner')
    const product = await createProduct(actor.businessId)
    const customer = await createCustomer(actor.businessId)
    const from = new Date('2025-01-01T00:00:00.000Z')
    const to = new Date('2025-01-09T23:59:59.999Z')
    for (let day = 0; day < 8; day += 1) {
      const createdAt = new Date(Date.UTC(2025, 0, day + 1, 12))
      await createOrder({
        ...actor,
        customerId: customer.id,
        productId: product.id,
        amount: day % 2 === 0 ? 10 : 20,
        createdAt,
      })
    }
    await createOrder({
      ...actor,
      customerId: customer.id,
      productId: product.id,
      amount: 1000,
      createdAt: new Date('2025-01-09T12:00:00.000Z'),
      paidAt: new Date('2025-01-10T12:00:00.000Z'),
    })

    const detected = await detectAnomaliesForBusiness(actor.businessId, {
      from,
      to,
    })
    expect(detected.anomalies.find((item) => item.type === 'sales_spike'))
      .toMatchObject({
        evidence: { 'Order value': '1000 LKR' },
      })
    expect(detected.anomalies.find((item) => item.type === 'payment_unusual'))
      .toMatchObject({
        evidence: { 'Collected payments': '0 LKR' },
      })
  })

  it('detects an unusual sales spike and deduplicates persisted anomalies', async () => {
    const points = Array.from({ length: 8 }, (_, index) => ({
      periodStart: new Date(Date.UTC(2025, 0, index + 1)),
      value: index % 2 === 0 ? 10 : 20,
    }))
    points.push({
      periodStart: new Date(Date.UTC(2025, 0, 9)),
      value: 1000,
    })
    expect(detectUnusualSales(points)).toHaveLength(1)

    const actor = await createActor('owner')
    const product = await createProduct(actor.businessId)
    const customer = await createCustomer(actor.businessId)
    const to = new Date()
    const start = new Date(to.getTime() - 8 * 24 * 60 * 60 * 1000)
    for (let day = 0; day < 8; day += 1) {
      await createOrder({
        ...actor,
        customerId: customer.id,
        productId: product.id,
        amount: day % 2 === 0 ? 10 : 20,
        createdAt: new Date(start.getTime() + day * 24 * 60 * 60 * 1000),
      })
    }
    await createOrder({
      ...actor,
      customerId: customer.id,
      productId: product.id,
      amount: 1000,
      createdAt: to,
    })

    const options = { from: start, to }
    const first = await detectAnomaliesForBusiness(actor.businessId, options)
    const second = await detectAnomaliesForBusiness(actor.businessId, options)
    expect(first.created).toBeGreaterThan(0)
    expect(second.created).toBe(0)
    expect(await BusinessAnomaly.countDocuments({ businessId: actor.businessId })).toBe(first.created)
  })

  it('uses a bounded period key for repeat inventory signals', () => {
    const movements = [{
      productId: oid(),
      productName: 'Stock item',
      movementCount: 20,
      stockoutEvents: 1,
      netChange: -10,
    }]
    const baseline = [
      { productId: movements[0].productId, movementCount: 1, stockoutEvents: 0 },
      { productId: oid(), movementCount: 2, stockoutEvents: 0 },
      { productId: oid(), movementCount: 1, stockoutEvents: 0 },
    ]
    const first = detectAbnormalInventoryMovements(movements, baseline, {
      periodKey: '2025-01-10',
    })
    const nextPeriod = detectAbnormalInventoryMovements(movements, baseline, {
      periodKey: '2025-01-11',
    })
    expect(first).toHaveLength(1)
    expect(first[0].deduplicationKey).not.toBe(nextPeriod[0].deduplicationKey)

    const constantBaseline = baseline.map((item) => ({
      ...item,
      movementCount: 2,
    }))
    const flatBaselineAnomaly = detectAbnormalInventoryMovements(
      [{ ...movements[0], movementCount: 10 }],
      constantBaseline,
      { periodKey: '2025-01-12' }
    )
    expect(flatBaselineAnomaly).toHaveLength(1)
    expect(flatBaselineAnomaly[0].evidence['Z-score'])
      .toBe('Undefined (constant baseline)')
  })

  it('acknowledges and resolves only an anomaly belonging to the active business', async () => {
    const actor = await createActor('owner')
    const other = await createActor('owner')
    const anomaly = await BusinessAnomaly.create({
      businessId: actor.businessId,
      type: 'sales_spike',
      severity: 'high',
      title: 'Unusual sales',
      message: 'Sales exceeded baseline',
      explanation: 'A review signal, not proof of error.',
      evidence: { actual: '100 LKR', baseline: '10 LKR' },
      deduplicationKey: `sales-${oid()}`,
    })
    const acknowledged = await acknowledgeAnomaly(
      actor.businessId,
      anomaly.id,
      actor.userId
    )
    expect(acknowledged.status).toBe('acknowledged')
    await expect(resolveAnomaly(other.businessId, anomaly.id, other.userId))
      .rejects.toThrow('Anomaly not found')
    const resolved = await resolveAnomaly(actor.businessId, anomaly.id, actor.userId)
    expect(resolved.status).toBe('resolved')
    expect(resolved.resolvedBy?.toString()).toBe(actor.userId)
    expect(resolved.resolvedAt).toBeInstanceOf(Date)
    await expect(acknowledgeAnomaly(actor.businessId, anomaly.id, actor.userId))
      .rejects.toMatchObject({ statusCode: 409 })
  })
})

describe('8.8 BI authorization and business isolation', () => {
  it('denies restricted analytics and never lists another business recommendations', async () => {
    const restricted = await createActor('inventory_staff')
    const restrictedAnomaly = await BusinessAnomaly.create({
      businessId: restricted.businessId,
      type: 'sales_spike',
      severity: 'medium',
      title: 'Review alert',
      message: 'A review signal',
      deduplicationKey: `restricted-${oid()}`,
    })
    const response = await request(app)
      .get('/api/v1/intelligence/sales')
      .set('Authorization', `Bearer ${restricted.token}`)
    expect(response.status).toBe(403)
    const action = await request(app)
      .post(`/api/v1/intelligence/anomalies/${restrictedAnomaly.id}/acknowledge`)
      .set('Authorization', `Bearer ${restricted.token}`)
    expect(action.status).toBe(403)
    await expect(executeBusinessTool(
      'get_business_intelligence',
      '{}',
      restricted.businessId,
      restricted.userId
    )).rejects.toMatchObject({ code: 'AI_TOOL_PERMISSION_DENIED' })

    const first = await createActor('owner')
    const second = await createActor('owner')
    await createProduct(first.businessId, { name: 'Page product 1' })
    await createProduct(first.businessId, { name: 'Page product 2' })
    await createProduct(first.businessId, { name: 'Page product 3' })
    await BusinessRecommendation.create({
      businessId: first.businessId,
      type: 'sales',
      title: 'First business',
      description: 'First',
      suggestedAction: 'Review',
      deduplicationKey: `first-${oid()}`,
    })
    await BusinessRecommendation.create({
      businessId: second.businessId,
      type: 'sales',
      title: 'Second business',
      description: 'Second',
      suggestedAction: 'Review',
      deduplicationKey: `second-${oid()}`,
    })

    const list = await request(app)
      .get('/api/v1/intelligence/recommendations')
      .set('Authorization', `Bearer ${first.token}`)
    expect(list.status).toBe(200)
    expect(list.body.data.recommendations.map((item: { title: string }) => item.title))
      .toEqual(['First business'])

    const inventoryPage = await request(app)
      .get('/api/v1/intelligence/inventory')
      .query({ period: '7d', page: '2', limit: '1' })
      .set('Authorization', `Bearer ${first.token}`)
    expect(inventoryPage.status).toBe(200)
    expect(inventoryPage.body.data.pagination).toMatchObject({
      page: 2,
      pageSize: 1,
      total: 3,
      totalPages: 3,
    })
    expect(inventoryPage.body.data.products).toHaveLength(1)
  })
})

describe('8.8 AI grounding', () => {
  it('uses recorded analytics, distinguishes forecasts, and returns stored recommendation evidence', async () => {
    const actor = await createActor('owner')
    const product = await createProduct(actor.businessId)
    const customer = await createCustomer(actor.businessId)
    await createOrder({
      ...actor,
      customerId: customer.id,
      productId: product.id,
      amount: 321,
      createdAt: new Date(),
    })
    const evidence = [
      { label: 'Paid revenue', value: '321 LKR', detail: 'Recorded payments' },
    ]
    await BusinessRecommendation.create({
      businessId: actor.businessId,
      type: 'sales',
      title: 'Review recorded sales',
      description: 'Recorded paid revenue was 321 LKR.',
      reasoning: 'Based on recorded payment history.',
      suggestedAction: 'Review the sales trend.',
      evidence,
      deduplicationKey: `grounding-${oid()}`,
    })

    const sales = await executeBusinessTool(
      'get_sales_summary',
      '{}',
      actor.businessId,
      actor.userId
    )
    expect(sales).toMatchObject({
      paidRevenue: 321,
      paidOrderCount: 1,
      currency: 'LKR',
    })

    const intelligence = await executeBusinessTool(
      'get_business_intelligence',
      '{}',
      actor.businessId,
      actor.userId
    ) as {
      sales: { summary: { paidRevenue: number } }
      forecast: { scope: string; summary: string; predictions: Array<{ predicted: number }> }
      recommendations: Array<{
        title: string
        reasoning: string
        evidence: Array<{ label: string; value: string; detail?: string }>
      }>
    }
    expect(intelligence.sales.summary.paidRevenue).toBe(321)
    expect(intelligence.forecast.scope).toBe('monthly_sales')
    expect(intelligence.forecast.summary.toLowerCase()).toContain('forecast')
    expect(intelligence.forecast.predictions).toHaveLength(3)
    expect(intelligence.recommendations[0]).toMatchObject({
      title: 'Review recorded sales',
      reasoning: 'Based on recorded payment history.',
      evidence,
    })
  })
})
