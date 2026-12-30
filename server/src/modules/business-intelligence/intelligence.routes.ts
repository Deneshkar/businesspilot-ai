import { Router } from 'express'
import { authenticate } from '../../middleware/auth.middleware'
import { requireBusinessAccess } from '../../middleware/business.middleware'
import { requirePermission } from '../../middleware/permission.middleware'
import { PERMISSIONS } from '../../config/permissions'
import {
  overview,
  sales,
  topProducts,
  slowProducts,
  inventory,
  reorderSuggestions,
  customers,
  inactiveCustomers,
  productForecast,
  productForecasts,
  monthlyForecast,
  forecastHistory,
  generateForecasts,
  recommendations,
  recommendationSummary,
  generateRecommendationsHandler,
  recommendationById,
  reviewRecommendationHandler,
  anomalies,
  detectAnomalies,
  acknowledge,
  resolve,
  generateAll,
} from './intelligence.controller'

const router = Router()
router.use(authenticate, requireBusinessAccess)

router.get('/overview', requirePermission(PERMISSIONS.ANALYTICS_VIEW), overview)
router.post('/generate', requirePermission(PERMISSIONS.RECOMMENDATIONS_MANAGE), generateAll)

router.get('/sales', requirePermission(PERMISSIONS.ANALYTICS_VIEW), sales)
router.get('/sales/top-products', requirePermission(PERMISSIONS.ANALYTICS_VIEW), topProducts)
router.get('/sales/slow-moving', requirePermission(PERMISSIONS.ANALYTICS_VIEW), slowProducts)

router.get('/inventory', requirePermission(PERMISSIONS.ANALYTICS_VIEW), inventory)
router.get('/inventory/reorders', requirePermission(PERMISSIONS.INVENTORY_VIEW), reorderSuggestions)

router.get('/customers', requirePermission(PERMISSIONS.CUSTOMER_INSIGHTS_VIEW), customers)
router.get('/customers/inactive', requirePermission(PERMISSIONS.CUSTOMER_INSIGHTS_VIEW), inactiveCustomers)

router.get('/forecasts/products', requirePermission(PERMISSIONS.FORECAST_VIEW), productForecasts)
router.get('/forecasts/product', requirePermission(PERMISSIONS.FORECAST_VIEW), productForecast)
router.get('/forecasts/monthly', requirePermission(PERMISSIONS.FORECAST_VIEW), monthlyForecast)
router.get('/forecasts/history', requirePermission(PERMISSIONS.FORECAST_VIEW), forecastHistory)
router.post('/forecasts/generate', requirePermission(PERMISSIONS.FORECAST_VIEW), generateForecasts)

router.get('/recommendations', requirePermission(PERMISSIONS.RECOMMENDATIONS_VIEW), recommendations)
router.get('/recommendations/summary', requirePermission(PERMISSIONS.RECOMMENDATIONS_VIEW), recommendationSummary)
router.post('/recommendations/generate', requirePermission(PERMISSIONS.RECOMMENDATIONS_MANAGE), generateRecommendationsHandler)
router.get('/recommendations/:id', requirePermission(PERMISSIONS.RECOMMENDATIONS_VIEW), recommendationById)
router.post('/recommendations/:id/review', requirePermission(PERMISSIONS.RECOMMENDATIONS_MANAGE), reviewRecommendationHandler)

router.get('/anomalies', requirePermission(PERMISSIONS.ANOMALIES_VIEW), anomalies)
router.post('/anomalies/detect', requirePermission(PERMISSIONS.ANOMALIES_MANAGE), detectAnomalies)
router.post('/anomalies/:id/acknowledge', requirePermission(PERMISSIONS.ANOMALIES_MANAGE), acknowledge)
router.post('/anomalies/:id/resolve', requirePermission(PERMISSIONS.ANOMALIES_MANAGE), resolve)

export default router
