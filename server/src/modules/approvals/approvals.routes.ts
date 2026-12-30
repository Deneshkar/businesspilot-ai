
import { Router } from 'express'

import { authenticate } from '../../middleware/auth.middleware'
import { requireBusinessAccess } from '../../middleware/business.middleware'
import {
  requirePermission,
  requireRole,
} from '../../middleware/permission.middleware'
import { PERMISSIONS } from '../../config/permissions'

import {
  createApproval,
  listApprovals,
  approveApproval,
  rejectApproval,
} from './approvals.controller'

const router = Router()

router.use(authenticate, requireBusinessAccess)

// Business members can submit proposals.
router.post('/', createApproval)

// Viewing requests requires approvals.view.
router.get(
  '/',
  requirePermission(PERMISSIONS.APPROVALS_VIEW),
  listApprovals
)

// Only owners and admins with approval permissions can approve or reject.
router.patch(
  '/:id/approve',
  requireRole('owner', 'admin'),
  requirePermission(PERMISSIONS.APPROVALS_APPROVE),
  approveApproval
)
router.patch(
  '/:id/reject',
  requireRole('owner', 'admin'),
  requirePermission(PERMISSIONS.APPROVALS_REJECT),
  rejectApproval
)

export default router
