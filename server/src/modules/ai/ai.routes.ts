
import { Router } from 'express'

import { authenticate } from '../../middleware/auth.middleware'
import { requireBusinessAccess } from '../../middleware/business.middleware'

import { chat, getActivities } from './ai.controller'

const router = Router()

router.use(authenticate, requireBusinessAccess)

router.post('/chat', chat)
router.get('/activity', getActivities)

export default router
