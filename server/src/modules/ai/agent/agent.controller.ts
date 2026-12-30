import type { Response } from 'express'
import mongoose from 'mongoose'
import { ZodError } from 'zod'

import type { BusinessRequest } from '../../../middleware/business.middleware'
import { PERMISSIONS } from '../../../config/permissions'
import BusinessAlert from '../../../models/BusinessAlert'
import {
  createAgentTask,
  getAgentTask,
  getTaskExecutions,
  listAgentTasks,
} from './agent.service'
import {
  buildTaskResponse,
  cancelTask,
  executeTask,
  resumeTask,
} from '../execution/execution.service'
import {
  createAgentTaskSchema,
  businessMemorySchema,
} from './agent.validation'
import {
  CAPABILITY_LABELS,
  CAPABILITY_TOOL_GROUPS,
  TOOL_METADATA,
  type AgentCapability,
} from '../tools/toolRegistry'
import {
  acknowledgeAlert,
  ALERT_PERMISSIONS,
  getAlertsForActor,
  runMonitoringForBusiness,
} from '../monitoring/monitoring.service'
import {
  confirmBusinessMemory,
  deleteBusinessMemory,
  listBusinessMemory,
  upsertBusinessMemory,
} from '../memory/businessMemory.service'

const sendError = (
  res: Response,
  error: unknown,
  fallbackStatus = 500,
  fallbackMessage = 'Unable to process AI request'
) => {
  if (error instanceof ZodError) {
    return res.status(400).json({
      success: false,
      message: 'Invalid request input',
      errors: error.issues,
    })
  }

  if (
    error instanceof Error &&
    'statusCode' in error &&
    typeof error.statusCode === 'number'
  ) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
    })
  }

  console.error('AI agent controller error:', error)

  return res.status(fallbackStatus).json({
    success: false,
    message: error instanceof Error ? error.message : fallbackMessage,
  })
}

const isOwnerOrAdmin = (role?: string): boolean =>
  role === 'owner' || role === 'admin'

const assertTaskActionResult = async (
  req: BusinessRequest,
  res: Response
): Promise<boolean> => {
  const taskId = String(req.params.id)
  const task = await getAgentTask(req.businessId!, taskId)

  if (
    String(task.userId) !== String(req.userId) &&
    !isOwnerOrAdmin(req.businessRole)
  ) {
    res.status(403).json({
      success: false,
      message:
        'Only the employee who created the task or an Owner/Admin can manage it',
    })
    return false
  }

  return true
}

export const createTask = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const input = createAgentTaskSchema.parse(req.body)

    const task = await createAgentTask({
      request: input.request,
      businessId: req.businessId!,
      userId: req.userId!,
      execute: input.execute,
    })

    return res.status(201).json({
      success: true,
      data: await buildTaskResponse(task),
    })
  } catch (error) {
    return sendError(res, error)
  }
}

export const listTasks = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const requestedLimit = Number(req.query.limit ?? 20)

    if (
      !Number.isInteger(requestedLimit) ||
      requestedLimit < 1 ||
      requestedLimit > 50
    ) {
      return res.status(400).json({
        success: false,
        message: 'Limit must be between 1 and 50',
      })
    }

    const tasks = await listAgentTasks(
      req.businessId!,
      requestedLimit
    )

    return res.status(200).json({
      success: true,
      count: tasks.length,
      data: tasks.map((task) => ({
        taskId: String(task._id),
        request: task.request,
        goal: task.goal ?? null,
        status: task.status,
        summary: task.summary ?? null,
        stepCount: task.plan.length,
        approvalCount: task.approvalIds.length,
        createdAt: (task as unknown as { createdAt?: Date }).createdAt,
        completedAt: task.completedAt ?? null,
      })),
    })
  } catch (error) {
    return sendError(res, error)
  }
}

export const getTask = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const task = await getAgentTask(
      req.businessId!,
      String(req.params.id)
    )
    const executions = await getTaskExecutions(
      req.businessId!,
      String(req.params.id)
    )

    return res.status(200).json({
      success: true,
      data: {
        ...(await buildTaskResponse(task)),
        executions,
      },
    })
  } catch (error) {
    return sendError(res, error)
  }
}

export const executeTaskHandler = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    if (!(await assertTaskActionResult(req, res))) {
      return
    }

    const task = await executeTask(
      String(req.params.id),
      req.businessId!
    )

    return res.status(200).json({
      success: true,
      data: await buildTaskResponse(task),
    })
  } catch (error) {
    return sendError(res, error)
  }
}

export const resumeTaskHandler = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    if (!(await assertTaskActionResult(req, res))) {
      return
    }

    const task = await resumeTask(
      String(req.params.id),
      req.businessId!
    )

    return res.status(200).json({
      success: true,
      data: await buildTaskResponse(task),
    })
  } catch (error) {
    return sendError(res, error)
  }
}

export const cancelTaskHandler = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    if (!(await assertTaskActionResult(req, res))) {
      return
    }

    const task = await cancelTask(
      String(req.params.id),
      req.businessId!
    )

    return res.status(200).json({
      success: true,
      data: await buildTaskResponse(task),
    })
  } catch (error) {
    return sendError(res, error)
  }
}

export const listCapabilities = async (
  _req: BusinessRequest,
  res: Response
) => {
  try {
    const capabilities = (
      Object.keys(CAPABILITY_TOOL_GROUPS) as AgentCapability[]
    ).map((capability) => ({
      capability,
      label: CAPABILITY_LABELS[capability],
      tools: CAPABILITY_TOOL_GROUPS[capability].map((toolName) => {
        const metadata = TOOL_METADATA[toolName]
        return {
          name: metadata.name,
          kind: metadata.kind,
          risk: metadata.risk,
          policy: metadata.policy,
          readOnly: metadata.readOnly,
          requiredPermission: metadata.requiredPermission,
        }
      }),
    }))

    return res.status(200).json({
      success: true,
      data: capabilities,
    })
  } catch (error) {
    return sendError(res, error)
  }
}

export const getAlerts = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const requestedLimit = Number(req.query.limit ?? 50)

    if (
      !Number.isInteger(requestedLimit) ||
      requestedLimit < 1 ||
      requestedLimit > 100
    ) {
      return res.status(400).json({
        success: false,
        message: 'Limit must be between 1 and 100',
      })
    }

    const alerts = await getAlertsForActor(
      req.businessId!,
      req.businessPermissions ?? [],
      requestedLimit
    )

    return res.status(200).json({
      success: true,
      count: alerts.length,
      data: alerts,
    })
  } catch (error) {
    return sendError(res, error, 500, 'Unable to retrieve alerts')
  }
}

export const runMonitoring = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const result = await runMonitoringForBusiness(req.businessId!)
    return res.status(200).json({
      success: true,
      data: result,
    })
  } catch (error) {
    return sendError(res, error, 500, 'Unable to run monitoring')
  }
}

export const acknowledgeAlertHandler = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const alertId = String(req.params.id)

    if (!mongoose.isValidObjectId(alertId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid alert ID',
      })
    }

    const alert = await BusinessAlert.findOne({
      _id: alertId,
      businessId: req.businessId,
    })

    if (!alert) {
      return res.status(404).json({
        success: false,
        message: 'Alert not found',
      })
    }

    const requiredPermission = ALERT_PERMISSIONS[alert.type]

    if (!(req.businessPermissions ?? []).includes(requiredPermission)) {
      return res.status(403).json({
        success: false,
        message: `You need the "${requiredPermission}" permission to acknowledge this alert`,
      })
    }

    const updated = await acknowledgeAlert(req.businessId!, alertId)

    return res.status(200).json({
      success: true,
      data: updated,
    })
  } catch (error) {
    return sendError(res, error, 500, 'Unable to acknowledge alert')
  }
}

export const listMemory = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const includeUnconfirmed = (
      req.businessPermissions ?? []
    ).includes(PERMISSIONS.SETTINGS_UPDATE)

    const memories = await listBusinessMemory(req.businessId!, {
      includeUnconfirmed,
    })

    return res.status(200).json({
      success: true,
      count: memories.length,
      data: memories,
    })
  } catch (error) {
    return sendError(res, error, 500, 'Unable to retrieve business memory')
  }
}

export const upsertMemory = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const input = businessMemorySchema.parse(req.body)
    const memory = await upsertBusinessMemory(
      req.businessId!,
      req.userId!,
      input
    )

    return res.status(200).json({
      success: true,
      message: 'Business memory saved',
      data: memory,
    })
  } catch (error) {
    return sendError(res, error, 500, 'Unable to save business memory')
  }
}

export const confirmMemoryHandler = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const memory = await confirmBusinessMemory(
      req.businessId!,
      String(req.params.id),
      req.userId!
    )

    return res.status(200).json({
      success: true,
      data: memory,
    })
  } catch (error) {
    return sendError(res, error, 500, 'Unable to confirm business memory')
  }
}

export const deleteMemoryHandler = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const result = await deleteBusinessMemory(
      req.businessId!,
      String(req.params.id)
    )

    return res.status(200).json({
      success: true,
      data: result,
    })
  } catch (error) {
    return sendError(res, error, 500, 'Unable to delete business memory')
  }
}
