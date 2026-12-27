
import { Router } from 'express'

import { authenticate } from '../../middleware/auth.middleware'
import { requireBusinessAccess } from '../../middleware/business.middleware'

import * as controller from './customers.controller'

const router = Router()

router.use(authenticate, requireBusinessAccess)

router.post('/', controller.create)
router.get('/', controller.list)
router.put('/:id', controller.update)
router.delete('/:id', controller.remove)

export default router
