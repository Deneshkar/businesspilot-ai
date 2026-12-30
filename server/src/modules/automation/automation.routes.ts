import { Router } from 'express'

import { authenticate } from '../../middleware/auth.middleware'
import { requireBusinessAccess } from '../../middleware/business.middleware'
import { requirePermission } from '../../middleware/permission.middleware'
import { PERMISSIONS } from '../../config/permissions'

import * as controller from './automation.controller'

const router = Router()

// Signed inbound webhook endpoint (verified via HMAC signature, no JWT).
router.post('/webhook', controller.receiveWebhook)

router.use(authenticate, requireBusinessAccess)

router.get(
  '/events',
  requirePermission(PERMISSIONS.REPORTS_VIEW),
  controller.listEvents
)
router.get(
  '/pending-payments',
  requirePermission(PERMISSIONS.REPORTS_VIEW),
  controller.pendingPayments
)
router.post(
  '/daily-summary',
  requirePermission(PERMISSIONS.REPORTS_VIEW),
  controller.triggerDailySummary
)
router.post(
  '/pending-payments',
  requirePermission(PERMISSIONS.REPORTS_VIEW),
  controller.triggerPendingPayments
)

export default router