
import { Router, type Response, type NextFunction } from 'express'

import { authenticate } from '../../middleware/auth.middleware'
import {
  requireBusinessAccess,
  type BusinessRequest,
} from '../../middleware/business.middleware'
import { requirePermission } from '../../middleware/permission.middleware'
import { PERMISSIONS } from '../../config/permissions'

import * as controller from './orders.controller'

const router = Router()

router.use(authenticate, requireBusinessAccess)

const requireOrderStatusPermission = (
  req: BusinessRequest,
  res: Response,
  next: NextFunction
) => {
  const status = req.body?.status
  const permission =
    status === 'cancelled'
      ? PERMISSIONS.ORDERS_CANCEL
      : PERMISSIONS.ORDERS_UPDATE_STATUS

  return requirePermission(permission)(req, res, next)
}

router.post(
  '/',
  requirePermission(PERMISSIONS.ORDERS_CREATE),
  controller.create
)
router.get(
  '/',
  requirePermission(PERMISSIONS.ORDERS_VIEW),
  controller.list
)
router.patch(
  '/:id/status',
  requireOrderStatusPermission,
  controller.updateStatus
)

// Record a payment for an order
router.post(
  '/:id/payments',
  requirePermission(PERMISSIONS.PAYMENTS_RECORD),
  controller.recordPayment
)

// View payment information for an order
router.get(
  '/:id/payments',
  requirePermission(PERMISSIONS.PAYMENTS_VIEW),
  controller.listPayments
)

export default router
