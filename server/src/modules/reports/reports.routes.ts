import { Router } from 'express'

import { authenticate } from '../../middleware/auth.middleware'
import { requireBusinessAccess } from '../../middleware/business.middleware'
import { requirePermission } from '../../middleware/permission.middleware'
import { PERMISSIONS } from '../../config/permissions'

import {
  dashboardSummary,
  analyticsReport,
  financialReconciliation,
  inventoryValuation,
} from './reports.controller'

const router = Router()

router.use(authenticate, requireBusinessAccess)

router.get(
  '/dashboard',
  requirePermission(PERMISSIONS.DASHBOARD_VIEW),
  dashboardSummary
)
router.get(
  '/analytics',
  requirePermission(PERMISSIONS.REPORTS_VIEW),
  analyticsReport
)
router.get(
  '/financial-reconciliation',
  requirePermission(PERMISSIONS.REPORTS_VIEW),
  financialReconciliation
)
router.get(
  '/inventory-valuation',
  requirePermission(PERMISSIONS.REPORTS_VIEW),
  inventoryValuation
)

export default router