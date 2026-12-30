import { getSalesAnalytics } from './analytics/salesAnalytics.service'
import { getInventoryIntelligence } from './analytics/inventoryAnalytics.service'
import { getCustomerInsights } from './analytics/customerAnalytics.service'
import { forecastMonthlySales } from './forecasting/forecasting.service'
import { generateRecommendations, listRecommendations } from './recommendations/recommendation.service'
import { detectAnomaliesForBusiness, listAnomalies } from './anomaly-detection/anomaly.service'
import { resolveAnalyticsRange, type DateRangeInput } from './analytics/analytics.helpers'

export const getBusinessIntelligenceOverview = async (
  businessId: string,
  options: DateRangeInput & { includeContacts?: boolean } = {}
) => {
  const range = resolveAnalyticsRange(options)
  const [sales, inventory, customers, forecast, recommendations, anomalies] =
    await Promise.all([
      getSalesAnalytics(businessId, { from: range.from, to: range.to }),
      getInventoryIntelligence(businessId, { from: range.from, to: range.to }),
      getCustomerInsights(businessId, {
        includeContact: options.includeContacts === true,
      }),
      forecastMonthlySales(businessId, { months: 3, store: false }),
      listRecommendations(businessId, { status: 'open', limit: 20 }),
      listAnomalies(businessId, { status: 'active', limit: 20 }),
    ])

  return {
    currency: 'LKR',
    range,
    sales,
    inventory,
    customers,
    forecast,
    recommendations,
    anomalies,
    narrative: [
      sales.summaryText,
      inventory.summaryText,
      customers.summaryText,
      `There are ${recommendations.length} open recommendation(s).`,
      `There are ${anomalies.count} active anomaly or review alert(s).`,
    ].join(' '),
    generatedAt: new Date(),
  }
}

export const generateBusinessIntelligence = async (
  businessId: string,
  options: DateRangeInput & { userId?: string } = {}
) => {
  const range = resolveAnalyticsRange(options)
  const [recommendations, anomalies, forecast] = await Promise.all([
    generateRecommendations(businessId, {
      from: range.from,
      to: range.to,
      userId: options.userId,
    }),
    detectAnomaliesForBusiness(businessId, {
      from: range.from,
      to: range.to,
      userId: options.userId,
    }),
    forecastMonthlySales(businessId, {
      months: 3,
      store: true,
      userId: options.userId,
    }),
  ])
  return {
    range,
    recommendations,
    anomalies,
    forecast,
    generatedAt: new Date(),
  }
}
