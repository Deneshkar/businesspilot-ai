
import { Router } from 'express'
import { authenticate } from '../../middleware/auth.middleware'
import { requireBusinessAccess } from '../../middleware/business.middleware'
import * as controller from './inventory.controller'

const router = Router()

router.use(authenticate, requireBusinessAccess)

router.post('/', controller.create)
router.get('/', controller.list)
router.put('/:id', controller.update)
router.patch('/:id/stock', controller.stock)
router.delete('/:id', controller.remove)

export default router
