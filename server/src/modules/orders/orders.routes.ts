
import { Router } from 'express'

import { authenticate } from '../../middleware/auth.middleware'
import { requireBusinessAccess } from '../../middleware/business.middleware'

import * as controller from './orders.controller'

const router = Router()

router.use(authenticate, requireBusinessAccess)

router.post('/', controller.create)
router.get('/', controller.list)
router.patch('/:id/status', controller.updateStatus)

// Record a payment for an order
router.post('/:id/payments', controller.recordPayment)

export default router
