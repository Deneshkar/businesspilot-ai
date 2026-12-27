import { Router } from 'express'

import { authenticate } from '../../middleware/auth.middleware'
import { requireBusinessAccess } from '../../middleware/business.middleware'

import {
  dashboardSummary,
  analyticsReport,
} from './reports.controller'

const router = Router()

router.use(authenticate, requireBusinessAccess)

router.get('/dashboard', dashboardSummary)
router.get('/analytics', analyticsReport)

export default router