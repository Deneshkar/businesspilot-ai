import mongoose from 'mongoose'

import AITask, { type AITaskDocument } from '../../../models/AITask'
import AITaskExecution from '../../../models/AITaskExecution'
import Approval from '../../../models/Approval'
import { resolveAIToolActor } from '../tools/toolAuthorization'
import { executeBusinessTool } from '../tools'
import { getToolMetadata } from '../tools/toolRegistry'
import { createAIActivity } from '../aiActivity.service'
import {
  getExecutionLimits,
  type AgentTaskResponse,
  type AgentExecutionLimits,
} from '../agent/agent.types'
import { ExecutionGuard, ExecutionGuardError } from './execution.guard'

export class TaskExecutionError extends Error {
  readonly statusCode: number

  constructor(message: string, statusCode = 400) {
    super(message)
    this.name = 'TaskExecutionError'
    this.statusCode = statusCode
  }
}

const FULL_TEMPLATE = /^\{\{\s*([A-Za-z0-9_.]+)\s*\}\}$/
const TEMPLATE_PATTERN = /\{\{\s*([A-Za-z0-9_.]+)\s*\}\}/g

export const getPathValue = (
  scope: unknown,
  path: string
): unknown => {
  let current: unknown = scope

  for (const segment of path.split('.')) {
    if (current === null || current === undefined) {
      return undefined
    }

    if (Array.isArray(current)) {
      const index = Number(segment)

      if (
        !Number.isInteger(index) ||
        index < 0 ||
        index >= current.length
      ) {
        return undefined
      }

      current = current[index]
    } else if (typeof current === 'object') {
      current = (current as Record<string, unknown>)[segment]
    } else {
      return undefined
    }
  }

  return current
}

export const resolveTemplates = (
  value: unknown,
  scope: Record<string, unknown>
): unknown => {
  if (typeof value === 'string') {
    const full = value.match(FULL_TEMPLATE)

    if (full) {
      return getPathValue(scope, full[1])
    }

    return value.replace(TEMPLATE_PATTERN, (_match, path: string) => {
      const resolved = getPathValue(scope, path)
      return resolved === undefined || resolved === null
        ? ''
        : String(resolved)
    })
  }

  if (Array.isArray(value)) {
    return value.map((item) => resolveTemplates(item, scope))
  }

  if (value && typeof value === 'object') {
    const output: Record<string, unknown> = {}

    for (const [key, entry] of Object.entries(
      value as Record<string, unknown>
    )) {
      output[key] = resolveTemplates(entry, scope)
    }

    return output
  }

  return value
}

const getMetadataForStep = (toolName: string | null) =>
  toolName ? getToolMetadata(toolName) : null

const recordExecution = async (input: {
  businessId: string
  taskId: string
  stepId: string
  userId: string
  toolName: string
  args: Record<string, unknown>
  capability: string | null
  kind: 'read' | 'prepare_approval' | 'analysis'
  risk: 'low' | 'medium' | 'high'
  status: 'success' | 'failed' | 'denied' | 'awaiting_approval' | 'skipped'
  result: unknown
  error: string | null
  durationMs: number
  approvalId?: string | null
}) => {
  try {
    await AITaskExecution.create({
      businessId: input.businessId,
      taskId: input.taskId,
      stepId: input.stepId,
      userId: input.userId,
      toolName: input.toolName,
      arguments: input.args,
      capability: input.capability,
      kind: input.kind,
      risk: input.risk,
      status: input.status,
      result: input.result ?? null,
      error: input.error,
      durationMs: input.durationMs,
      approvalId: input.approvalId ?? null,
    })
  } catch (error) {
    console.error('AI task execution audit error:', error)
  }
}

const activityStatusFor = (
  status: string
): 'success' | 'failed' | 'pending' => {
  if (status === 'awaiting_approval') return 'pending'
  if (status === 'success') return 'success'
  return 'failed'
}

const recordActivity = async (input: {
  businessId: string
  userId: string
  action: string
  description: string
  toolStatus: string
  requiredPermission: string | null
  errorCode: string | null
  taskId: string
  stepId: string
  capability: string | null
  risk: string
  durationMs: number
}) => {
  try {
    await createAIActivity({
      businessId: input.businessId,
      userId: input.userId,
      action: input.action,
      description: input.description.slice(0, 300),
      status: activityStatusFor(input.toolStatus),
      requiredPermission: input.requiredPermission,
      errorCode: input.errorCode,
      taskId: input.taskId,
      stepId: input.stepId,
      capability: input.capability,
      risk: input.risk,
      durationMs: input.durationMs,
    })
  } catch (error) {
    console.error('AI activity logging error:', error)
  }
}

interface ToolCallOutcome {
  ok: boolean
  result?: unknown
  errorMessage?: string
  errorCode?: string | null
  denied?: boolean
  durationMs: number
  status: string
  approvalId?: string | null
}

const invokeTool = async (input: {
  toolName: string
  args: Record<string, unknown>
  businessId: string
  userId: string
  taskId: string
  stepId: string
  readOnly: boolean
  maxRetries: number
  guard: ExecutionGuard
  capability: string | null
  risk: string
  requiredPermission: string | null
}): Promise<ToolCallOutcome> => {
  const argsString = JSON.stringify(input.args)
  let attempt = 0

  while (true) {
    const startedAt = Date.now()

    try {
      const result = await executeBusinessTool(
        input.toolName,
        argsString,
        input.businessId,
        input.userId,
        { taskId: input.taskId, stepId: input.stepId }
      )
      const durationMs = Date.now() - startedAt
      const resultRecord =
        typeof result === 'object' && result !== null
          ? (result as Record<string, unknown>)
          : {}
      const isFailure = resultRecord.success === false

      if (isFailure) {
        const message =
          typeof resultRecord.message === 'string'
            ? resultRecord.message
            : 'The requested operation could not be completed.'
        const errorCode =
          typeof resultRecord.code === 'string'
            ? resultRecord.code
            : 'AI_TOOL_EXECUTION_FAILED'

        return {
          ok: false,
          result,
          errorMessage: message,
          errorCode,
          durationMs,
          status: 'failed',
        }
      }

      const approvalId =
        typeof resultRecord.approvalId === 'string'
          ? resultRecord.approvalId
          : null
      const awaiting =
        resultRecord.status === 'pending' || approvalId !== null

      return {
        ok: true,
        result,
        durationMs,
        status: awaiting ? 'awaiting_approval' : 'success',
        approvalId,
      }
    } catch (error) {
      const durationMs = Date.now() - startedAt
      const isPermission =
        error instanceof Error && error.name === 'AIToolPermissionError'
      const errorCode = isPermission
        ? 'AI_TOOL_PERMISSION_DENIED'
        : 'AI_TOOL_EXECUTION_FAILED'
      const message =
        error instanceof Error
          ? error.message
          : 'The requested operation could not be completed.'

      const canRetry =
        input.readOnly &&
        !isPermission &&
        attempt < input.maxRetries &&
        input.guard.canRetry()

      if (canRetry) {
        attempt += 1
        input.guard.consumeRetry()
        continue
      }

      return {
        ok: false,
        result: isPermission
          ? {
              success: false,
              code: errorCode,
              message,
              requiredPermission: input.requiredPermission,
            }
          : { success: false, code: errorCode, message },
        errorMessage: message,
        errorCode,
        denied: isPermission,
        durationMs,
        status: isPermission ? 'denied' : 'failed',
      }
    }
  }
}

const buildTaskSummary = (task: AITaskDocument): string => {
  const lines: string[] = []
  const goal = task.goal ?? task.request
  lines.push(`Goal: ${goal}`)

  for (const step of task.plan) {
    let detail = ''

    if (step.status === 'failed' && step.error) {
      detail = ` (${step.error})`
    } else if (step.status === 'awaiting_approval' && step.approvalId) {
      detail = ` (awaiting approval ${String(step.approvalId)})`
    } else if (step.result) {
      const result = step.result as Record<string, unknown>

      if (typeof result.count === 'number') {
        detail = ` (${result.count} result${result.count === 1 ? '' : 's'})`
      }
    }

    lines.push(`- ${step.title}: ${step.status}${detail}`)
  }

  if (/supplier/i.test(task.request)) {
    lines.push(
      'Note: supplier information is not stored in the current business data model, so it could not be included.'
    )
  }

  if (task.status === 'awaiting_approval') {
    lines.push(
      'Sensitive operations require Owner/Admin approval before they are applied.'
    )
  }

  return lines.join('\n').slice(0, 4000)
}

export const buildTaskResponse = async (
  task: AITaskDocument
): Promise<AgentTaskResponse> => {
  const approvals = task.approvalIds.length
    ? await Approval.find({
        _id: { $in: task.approvalIds },
        businessId: task.businessId,
      })
        .select('title status')
        .lean()
    : []

  return {
    taskId: String(task._id),
    request: task.request,
    goal: task.goal ?? null,
    status: task.status,
    summary: task.summary ?? null,
    plan: task.plan.map((step) => ({
      stepId: step.stepId,
      title: step.title,
      toolName: step.toolName ?? null,
      capability: step.capability ?? null,
      kind: step.kind ?? 'analysis',
      risk: step.risk ?? 'low',
      policy: step.policy ?? null,
      dependsOn: step.dependsOn ?? [],
      status: step.status,
      result: step.result ?? undefined,
      error: step.error ?? null,
      approvalId: step.approvalId ? String(step.approvalId) : null,
      durationMs: step.durationMs ?? null,
    })),
    approvals: task.approvalIds.map((approvalId) => {
      const found = approvals.find(
        (approval) => String(approval._id) === String(approvalId)
      )

      const matchingStep = task.plan.find(
        (step) => step.approvalId && String(step.approvalId) === String(approvalId)
      )

      return {
        approvalId: String(approvalId),
        stepId: matchingStep?.stepId ?? null,
        status: found?.status ?? 'pending',
        title: found?.title,
      }
    }),
    errors: task.plan
      .filter((step) => Boolean(step.error))
      .map((step) => `${step.stepId}: ${step.error}`),
    error: task.error ?? null,
    createdAt: task.createdAt as Date | undefined,
    completedAt: task.completedAt ?? null,
  }
}

const claimTask = async (
  taskId: string,
  businessId: string,
  allowResume: boolean
) => {
  const claimed = await AITask.findOneAndUpdate(
    { _id: taskId, businessId, status: 'pending' },
    {
      $set: {
        status: 'executing',
        startedAt: new Date(),
      },
    },
    { new: true }
  )

  if (claimed || !allowResume) {
    return claimed
  }

  return AITask.findOneAndUpdate(
    {
      _id: taskId,
      businessId,
      status: 'executing',
      plan: { $elemMatch: { status: 'running' } },
    },
    {
      $set: {
        status: 'executing',
        'plan.$[step].status': 'pending',
        'plan.$[step].startedAt': null,
      },
    },
    {
      new: true,
      arrayFilters: [{ 'step.status': 'running' }],
    }
  )
}

const runClaimedTask = async (
  task: AITaskDocument
): Promise<AITaskDocument> => {
  const businessId = String(task.businessId)
  const userId = String(task.userId)
  const taskId = String(task._id)
  const actor = await resolveAIToolActor(businessId, userId)
  const limits: AgentExecutionLimits = getExecutionLimits(
    (task.limits ?? {}) as Partial<AgentExecutionLimits>
  )
  const guard = new ExecutionGuard(limits)

  const resultsByStepId: Record<string, unknown> = {}
  const getStep = (stepId: string) =>
    task.plan.find((step) => step.stepId === stepId)

  for (const step of task.plan) {
    if (step.status === 'completed' && step.result !== null) {
      resultsByStepId[step.stepId] = step.result
    }
  }

  let failedStop = false

  const runStep = async (
    step: (typeof task.plan)[number]
  ): Promise<'ok' | 'failed'> => {
    const toolName = step.toolName

    if (!toolName) {
      step.status = 'failed'
      step.error = 'Step has no registered tool'
      return 'failed'
    }

    const metadata = getMetadataForStep(toolName)

    if (!metadata) {
      step.status = 'failed'
      step.error = `Tool "${toolName}" is not registered`
      return 'failed'
    }

    try {
      guard.assertWithinDuration()
      guard.markStepStarted(step.stepId)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Execution guard failed'
      const code =
        error instanceof ExecutionGuardError
          ? error.code
          : 'EXECUTION_GUARD_FAILED'
      await recordExecution({
        businessId,
        taskId,
        stepId: step.stepId,
        userId,
        toolName,
        args: (step.arguments ?? {}) as Record<string, unknown>,
        capability: metadata.capability,
        kind: metadata.kind,
        risk: metadata.risk,
        status: 'failed',
        result: null,
        error: message,
        durationMs: 0,
      })
      await recordActivity({
        businessId,
        userId,
        action: toolName,
        description: `Blocked by execution guard (${code}): ${message}`,
        toolStatus: 'failed',
        requiredPermission: metadata.requiredPermission,
        errorCode: code,
        taskId,
        stepId: step.stepId,
        capability: metadata.capability,
        risk: metadata.risk,
        durationMs: 0,
      })
      step.status = 'failed'
      step.error = message
      step.completedAt = new Date()
      return 'failed'
    }

    const stepStartedAt = Date.now()
    step.status = 'running'
    step.startedAt = new Date()

    let invocations: Array<Record<string, unknown>>

    try {
      if (step.forEach) {
        const forEach = step.forEach as { from: string; as?: string }
        const source = getPathValue(resultsByStepId, forEach.from)

        if (!Array.isArray(source)) {
          throw new ExecutionGuardError(
            'INVALID_FOREACH_SOURCE',
            `Step "${step.stepId}" expected an array at "${forEach.from}".`
          )
        }

        const alias = forEach.as || 'item'
        invocations = source.map((item) =>
          resolveTemplates(step.arguments, {
            ...resultsByStepId,
            [alias]: item,
          }) as Record<string, unknown>
        )
      } else {
        invocations = [
          resolveTemplates(
            step.arguments,
            resultsByStepId
          ) as Record<string, unknown>,
        ]
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Invalid step arguments'
      step.status = 'failed'
      step.error = message
      step.completedAt = new Date()
      step.durationMs = Date.now() - stepStartedAt
      return 'failed'
    }

    if (invocations.length === 0) {
      step.status = 'completed'
      step.result = { count: 0, items: [] }
      step.completedAt = new Date()
      step.durationMs = Date.now() - stepStartedAt
      resultsByStepId[step.stepId] = step.result
      return 'ok'
    }

    const results: unknown[] = []
    const approvalIds: string[] = []
    let anyFailure = false
    let failureMessage: string | null = null

    for (const args of invocations) {
      if (task.cancelRequested) {
        break
      }

      try {
        guard.assertWithinDuration()
        guard.countToolCall(toolName)
        guard.recordToolInvocation(toolName, args)
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Execution guard failed'
        const code =
          error instanceof ExecutionGuardError
            ? error.code
            : 'EXECUTION_GUARD_FAILED'
        await recordExecution({
          businessId,
          taskId,
          stepId: step.stepId,
          userId,
          toolName,
          args,
          capability: metadata.capability,
          kind: metadata.kind,
          risk: metadata.risk,
          status: 'failed',
          result: null,
          error: message,
          durationMs: 0,
        })
        await recordActivity({
          businessId,
          userId,
          action: toolName,
          description: `Blocked by execution guard (${code}): ${message}`,
          toolStatus: 'failed',
          requiredPermission: metadata.requiredPermission,
          errorCode: code,
          taskId,
          stepId: step.stepId,
          capability: metadata.capability,
          risk: metadata.risk,
          durationMs: 0,
        })
        anyFailure = true
        failureMessage = message
        break
      }

      const outcome = await invokeTool({
        toolName,
        args,
        businessId,
        userId,
        taskId,
        stepId: step.stepId,
        readOnly: metadata.readOnly,
        maxRetries: limits.maxRetries,
        guard,
        capability: metadata.capability,
        risk: metadata.risk,
        requiredPermission: metadata.requiredPermission,
      })

      const approvalId = outcome.approvalId ?? null

      await recordExecution({
        businessId,
        taskId,
        stepId: step.stepId,
        userId,
        toolName,
        args,
        capability: metadata.capability,
        kind: metadata.kind,
        risk: metadata.risk,
        status:
          outcome.ok === false
            ? outcome.denied
              ? 'denied'
              : 'failed'
            : outcome.status === 'awaiting_approval'
              ? 'awaiting_approval'
              : 'success',
        result: outcome.result ?? null,
        error: outcome.ok ? null : (outcome.errorMessage ?? null),
        durationMs: outcome.durationMs,
        approvalId,
      })

      await recordActivity({
        businessId,
        userId,
        action: toolName,
        description: outcome.ok
          ? outcome.status === 'awaiting_approval'
            ? `Created approval request via ${toolName}.`
            : `Executed ${toolName} successfully.`
          : `Failed to execute ${toolName}: ${outcome.errorMessage ?? 'Unknown error'}`,
        toolStatus: outcome.ok ? outcome.status : 'failed',
        requiredPermission: metadata.requiredPermission,
        errorCode: outcome.ok ? null : (outcome.errorCode ?? null),
        taskId,
        stepId: step.stepId,
        capability: metadata.capability,
        risk: metadata.risk,
        durationMs: outcome.durationMs,
      })

      if (!outcome.ok) {
        results.push(outcome.result)
        anyFailure = true
        failureMessage = outcome.errorMessage ?? 'Tool execution failed'
        break
      }

      results.push(outcome.result)

      if (approvalId) {
        approvalIds.push(approvalId)
      }
    }

    step.completedAt = new Date()
    step.durationMs = Date.now() - stepStartedAt

    if (anyFailure) {
      step.status = 'failed'
      step.error = failureMessage
      step.result = results.length > 0 ? { items: results } : null
      return 'failed'
    }

    if (task.cancelRequested) {
      step.status = 'pending'
      step.startedAt = null
      step.completedAt = null
      step.durationMs = null
      return 'ok'
    }

    if (approvalIds.length > 0) {
      step.status = 'awaiting_approval'
      step.approvalId = new mongoose.Types.ObjectId(approvalIds[0])
      step.result = step.forEach
        ? { count: results.length, items: results, approvalIds }
        : results[0]

      for (const approvalId of approvalIds) {
        if (
          !task.approvalIds.some(
            (existing) => String(existing) === approvalId
          )
        ) {
          task.approvalIds.push(new mongoose.Types.ObjectId(approvalId))
        }
      }

      resultsByStepId[step.stepId] = step.result
      return 'ok'
    }

    step.status = 'completed'
    step.result = step.forEach
      ? { count: results.length, items: results }
      : results[0]
    resultsByStepId[step.stepId] = step.result
    return 'ok'
  }

  try {
    const maxIterations = limits.maxSteps * 2 + 4

    for (let iteration = 0; iteration < maxIterations; iteration++) {
      if (task.cancelRequested) {
        break
      }

      guard.assertWithinDuration()

      for (const step of task.plan) {
        if (step.status !== 'pending') {
          continue
        }

        const blockingDependency = step.dependsOn.find((dependency) => {
          const dependencyStep = getStep(dependency)
          return (
            dependencyStep &&
            (dependencyStep.status === 'failed' ||
              dependencyStep.status === 'skipped')
          )
        })

        if (blockingDependency) {
          step.status = 'skipped'
          step.error = `Skipped because dependency "${blockingDependency}" did not complete.`
        }
      }

      const ready = task.plan.filter(
        (step) =>
          step.status === 'pending' &&
          step.dependsOn.every((dependency) => {
            const dependencyStep = getStep(dependency)
            return !dependencyStep || dependencyStep.status === 'completed'
          })
      )

      if (ready.length === 0) {
        break
      }

      const allReadOnly = ready.every((step) => {
        const metadata = getMetadataForStep(step.toolName ?? null)
        return metadata?.readOnly === true
      })

      if (allReadOnly && ready.length > 1) {
        await Promise.all(ready.map((step) => runStep(step)))
      } else {
        for (const step of ready) {
          const outcome = await runStep(step)

          if (outcome === 'failed') {
            failedStop = true
            break
          }

          if (task.cancelRequested) {
            break
          }
        }
      }

      if (failedStop || task.plan.some((step) => step.status === 'failed')) {
        break
      }
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Task execution failed'
    task.error = message
    task.status = 'failed'
    task.completedAt = new Date()
    await task.save()
    return task
  }

  const anyFailed = task.plan.some((step) => step.status === 'failed')

  if (anyFailed) {
    for (const step of task.plan) {
      if (step.status === 'pending' || step.status === 'running') {
        step.status = 'skipped'
        step.error =
          'Skipped because the task stopped after a required step failed.'
      }
    }
  }

  const anyAwaiting = task.plan.some(
    (step) => step.status === 'awaiting_approval'
  )
  const anyPending = task.plan.some(
    (step) => step.status === 'pending' || step.status === 'running'
  )

  if (task.cancelRequested && !anyFailed && !anyAwaiting) {
    task.status = 'cancelled'
  } else if (task.cancelRequested) {
    task.status = 'cancelled'
  } else if (anyFailed) {
    task.status = 'failed'
    task.error =
      task.plan.find((step) => step.status === 'failed')?.error ??
      'Task failed'
  } else if (anyAwaiting) {
    task.status = 'awaiting_approval'
  } else if (anyPending) {
    task.status = 'pending'
  } else {
    task.status = 'completed'
  }

  if (['completed', 'failed', 'cancelled', 'rejected'].includes(task.status)) {
    task.completedAt = new Date()
  } else {
    task.completedAt = null
  }

  task.summary = buildTaskSummary(task)
  task.response = await buildTaskResponse(task)
  await task.save()
  return task
}

export const executeTask = async (
  taskId: string,
  businessId: string,
  options: { resume?: boolean } = {}
): Promise<AITaskDocument> => {
  if (!mongoose.isValidObjectId(taskId)) {
    throw new TaskExecutionError('Invalid task ID', 400)
  }

  const task = await AITask.findOne({ _id: taskId, businessId })

  if (!task) {
    throw new TaskExecutionError('AI task not found', 404)
  }

  const claimed = await claimTask(taskId, businessId, Boolean(options.resume))

  if (!claimed) {
    throw new TaskExecutionError(
      'AI task is not in an executable state',
      409
    )
  }

  return runClaimedTask(claimed)
}

export const resumeTask = async (
  taskId: string,
  businessId: string
): Promise<AITaskDocument> => executeTask(taskId, businessId, { resume: true })

export const cancelTask = async (
  taskId: string,
  businessId: string
): Promise<AITaskDocument> => {
  if (!mongoose.isValidObjectId(taskId)) {
    throw new TaskExecutionError('Invalid task ID', 400)
  }

  const task = await AITask.findOne({ _id: taskId, businessId })

  if (!task) {
    throw new TaskExecutionError('AI task not found', 404)
  }

  if (
    ['completed', 'failed', 'cancelled', 'rejected'].includes(task.status)
  ) {
    throw new TaskExecutionError(
      'AI task has already reached a terminal state',
      409
    )
  }

  task.cancelRequested = true

  if (task.status !== 'executing') {
    task.status = 'cancelled'
    task.completedAt = new Date()
    task.summary = buildTaskSummary(task)
    task.response = await buildTaskResponse(task)
  }

  await task.save()
  return task
}
