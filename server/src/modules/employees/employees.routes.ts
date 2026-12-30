import { Router } from 'express'

import { authenticate } from '../../middleware/auth.middleware'
import { requireBusinessAccess } from '../../middleware/business.middleware'
import {
  requirePermission,
  requireRole,
} from '../../middleware/permission.middleware'
import { PERMISSIONS } from '../../config/permissions'

import * as controller from './employees.controller'

const router = Router()

router.use(authenticate, requireBusinessAccess)

router.get(
  '/',
  requirePermission(PERMISSIONS.EMPLOYEES_VIEW),
  controller.list
)

router.post(
  '/',
  requirePermission(PERMISSIONS.EMPLOYEES_INVITE),
  controller.create
)

router.patch(
  '/:id/permissions',
  requireRole('owner'),
  requirePermission(PERMISSIONS.EMPLOYEES_MANAGE_PERMISSIONS),
  controller.updatePermissions
)

router.patch(
  '/:id/status',
  requirePermission(PERMISSIONS.EMPLOYEES_SUSPEND),
  controller.updateStatus
)

router.patch(
  '/:id',
  requirePermission(PERMISSIONS.EMPLOYEES_UPDATE_ROLE),
  controller.update
)

export default router
