
import { Router } from 'express'

import { authenticate } from '../../middleware/auth.middleware'
import { requireBusinessAccess } from '../../middleware/business.middleware'
import { requirePermission } from '../../middleware/permission.middleware'
import { PERMISSIONS } from '../../config/permissions'

import { chat, getActivities } from './ai.controller'

const router = Router()

router.use(authenticate, requireBusinessAccess)

router.post('/chat', chat)
router.get(
  '/activity',
  requirePermission(PERMISSIONS.DASHBOARD_VIEW),
  getActivities
)

export default router
