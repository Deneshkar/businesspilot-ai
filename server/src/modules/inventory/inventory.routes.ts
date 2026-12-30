
import { Router } from 'express'
import { authenticate } from '../../middleware/auth.middleware'
import { requireBusinessAccess } from '../../middleware/business.middleware'
import { requirePermission } from '../../middleware/permission.middleware'
import { PERMISSIONS } from '../../config/permissions'
import * as controller from './inventory.controller'

const router = Router()

router.use(authenticate, requireBusinessAccess)

router.post(
  '/',
  requirePermission(PERMISSIONS.INVENTORY_CREATE),
  controller.create
)
router.get(
  '/',
  requirePermission(PERMISSIONS.INVENTORY_VIEW),
  controller.list
)
router.get(
  '/audit',
  requirePermission(PERMISSIONS.INVENTORY_VIEW),
  controller.audit
)
router.get(
  '/:id/movements',
  requirePermission(PERMISSIONS.INVENTORY_VIEW),
  controller.movements
)
router.put(
  '/:id',
  requirePermission(PERMISSIONS.INVENTORY_UPDATE),
  controller.update
)
router.patch(
  '/:id/stock',
  requirePermission(PERMISSIONS.INVENTORY_ADJUST_STOCK),
  controller.stock
)
router.delete(
  '/:id',
  requirePermission(PERMISSIONS.INVENTORY_DELETE),
  controller.remove
)

export default router
