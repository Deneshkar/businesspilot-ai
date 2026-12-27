
import { Router } from 'express'

import { authenticate } from '../../middleware/auth.middleware'
import {
  requireBusinessAccess,
  type BusinessRequest,
} from '../../middleware/business.middleware'

import {
  createApproval,
  listApprovals,
  approveApproval,
  rejectApproval,
} from './approvals.controller'

const router = Router()

router.use(authenticate, requireBusinessAccess)

// Only owners and admins can make approval decisions.
const requireApprovalReviewer = (
  req: BusinessRequest,
  res: Parameters<typeof requireBusinessAccess>[1],
  next: Parameters<typeof requireBusinessAccess>[2]
) => {
  if (
    req.businessRole !== 'owner' &&
    req.businessRole !== 'admin'
  ) {
    return res.status(403).json({
      success: false,
      message: 'Only business owners and admins can review approval requests',
    })
  }

  next()
}

// Business members can submit proposals.
router.post('/', createApproval)

// All active business members can view requests.
router.get('/', listApprovals)

// Only owners and admins can approve or reject.
router.patch('/:id/approve', requireApprovalReviewer, approveApproval)
router.patch('/:id/reject', requireApprovalReviewer, rejectApproval)

export default router
