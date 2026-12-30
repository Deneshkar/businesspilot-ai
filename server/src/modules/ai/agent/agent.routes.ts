import { Router } from 'express'

import { authenticate } from '../../../middleware/auth.middleware'
import { requireBusinessAccess } from '../../../middleware/business.middleware'
import { requirePermission } from '../../../middleware/permission.middleware'
import { PERMISSIONS } from '../../../config/permissions'

import {
  acknowledgeAlertHandler,
  cancelTaskHandler,
  confirmMemoryHandler,
  createTask,
  deleteMemoryHandler,
  executeTaskHandler,
  getAlerts,
  getTask,
  listCapabilities,
  listMemory,
  listTasks,
  resumeTaskHandler,
  runMonitoring,
  upsertMemory,
} from './agent.controller'

const router = Router()

router.use(authenticate, requireBusinessAccess)

router.post('/tasks', createTask)
router.get(
  '/tasks',
  requirePermission(PERMISSIONS.DASHBOARD_VIEW),
  listTasks
)
router.get(
  '/tasks/:id',
  requirePermission(PERMISSIONS.DASHBOARD_VIEW),
  getTask
)
router.post('/tasks/:id/execute', executeTaskHandler)
router.post('/tasks/:id/resume', resumeTaskHandler)
router.post('/tasks/:id/cancel', cancelTaskHandler)

router.get(
  '/capabilities',
  requirePermission(PERMISSIONS.DASHBOARD_VIEW),
  listCapabilities
)

router.get(
  '/alerts',
  requirePermission(PERMISSIONS.DASHBOARD_VIEW),
  getAlerts
)
router.patch(
  '/alerts/:id/acknowledge',
  requirePermission(PERMISSIONS.DASHBOARD_VIEW),
  acknowledgeAlertHandler
)
router.post(
  '/monitoring/run',
  requirePermission(PERMISSIONS.SETTINGS_UPDATE),
  runMonitoring
)

router.get(
  '/memory',
  requirePermission(PERMISSIONS.SETTINGS_VIEW),
  listMemory
)
router.post(
  '/memory',
  requirePermission(PERMISSIONS.SETTINGS_UPDATE),
  upsertMemory
)
router.patch(
  '/memory/:id/confirm',
  requirePermission(PERMISSIONS.SETTINGS_UPDATE),
  confirmMemoryHandler
)
router.delete(
  '/memory/:id',
  requirePermission(PERMISSIONS.SETTINGS_UPDATE),
  deleteMemoryHandler
)

export default router
