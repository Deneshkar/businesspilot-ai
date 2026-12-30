
import { Router } from 'express'

import { authenticate } from '../../middleware/auth.middleware'
import { requireBusinessAccess } from '../../middleware/business.middleware'
import { requirePermission } from '../../middleware/permission.middleware'
import { PERMISSIONS } from '../../config/permissions'

import * as controller from './customers.controller'

const router = Router()

router.use(authenticate, requireBusinessAccess)

router.post(
  '/',
  requirePermission(PERMISSIONS.CUSTOMERS_CREATE),
  controller.create
)
router.get(
  '/',
  requirePermission(PERMISSIONS.CUSTOMERS_VIEW),
  controller.list
)
router.put(
  '/:id',
  requirePermission(PERMISSIONS.CUSTOMERS_UPDATE),
  controller.update
)
router.delete(
  '/:id',
  requirePermission(PERMISSIONS.CUSTOMERS_DELETE),
  controller.remove
)

export default router
