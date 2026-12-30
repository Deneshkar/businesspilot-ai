import mongoose from 'mongoose'

import AITask, { type AITaskDocument } from '../../../models/AITask'
import AITaskExecution from '../../../models/AITaskExecution'
import { resolveAIToolActor } from '../tools/toolAuthorization'
import {
  getExecutionLimits,
  type AgentExecutionContext,
  type AgentExecutionLimits,
  type AgentTaskResponse,
} from './agent.types'
import {
  buildPlanForRequest,
  PlanValidationError,
} from '../planning/planning.service'
import type { ResolvedPlanStep } from '../planning/planning.types'
import { getConfirmedMemoryContext } from '../memory/businessMemory.service'
import {
  buildTaskResponse,
  executeTask,
} from '../execution/execution.service'

export class AgentTaskError extends Error {
  readonly statusCode: number

  constructor(message: string, statusCode = 400) {
    super(message)
    this.name = 'AgentTaskError'
    this.statusCode = statusCode
  }
}

export const buildAgentContext = async (
  businessId: string,
  userId: string,
  limitOverrides?: Partial<AgentExecutionLimits>
): Promise<AgentExecutionContext> => {
  const actor = await resolveAIToolActor(businessId, userId)

  return {
    ...actor,
    limits: getExecutionLimits(limitOverrides),
  }
}

const toStoredStep = (
  step: ResolvedPlanStep,
  status: 'pending' | 'failed' = 'pending',
  error?: string
) => ({
  stepId: step.stepId,
  title: step.title,
  description: step.description,
  toolName: step.toolName,
  arguments: step.arguments,
  forEach: step.forEach ?? null,
  dependsOn: step.dependsOn,
  capability: step.capability,
  kind: step.kind,
  risk: step.risk,
  policy: step.policy,
  status,
  error: error ?? null,
})

export const createAgentTask = async (input: {
  request: string
  businessId: string
  userId: string
  execute?: boolean
  limits?: Partial<AgentExecutionLimits>
}): Promise<AITaskDocument> => {
  const context = await buildAgentContext(
    input.businessId,
    input.userId,
    input.limits
  )

  const task = await AITask.create({
    businessId: input.businessId,
    userId: input.userId,
    request: input.request,
    status: 'planning',
    limits: context.limits,
  })

  try {
    const memoryContext = await getConfirmedMemoryContext(input.businessId)
    const result = await buildPlanForRequest({
      request: input.request,
      context,
      memoryContext,
    })

    task.goal = result.plan.goal

    if (!result.validation.valid) {
      const issueByStep = new Map<string, string>()

      for (const issue of result.validation.issues) {
        if (issue.stepId && !issueByStep.has(issue.stepId)) {
          issueByStep.set(issue.stepId, issue.message)
        }
      }

      task.plan = result.validation.steps.map((step) => {
        const stepError = issueByStep.get(step.stepId)
        return toStoredStep(
          step,
          stepError ? 'failed' : 'pending',
          stepError
        )
      }) as unknown as typeof task.plan
      task.status = 'failed'
      task.error =
        result.validation.issues.map((issue) => issue.message).join('; ') ||
        'The generated plan is invalid.'
      task.summary = `Unable to create an executable plan:\n${result.validation.issues
        .map((issue) => `- ${issue.message}`)
        .join('\n')}`
      task.completedAt = new Date()
      await task.save()
      task.response = await buildTaskResponse(task)
      await task.save()
      return task
    }

    task.plan = result.validation.steps.map((step) =>
      toStoredStep(step)
    ) as unknown as typeof task.plan
    task.status = 'pending'
    await task.save()
  } catch (error) {
    const message =
      error instanceof PlanValidationError
        ? error.issues.map((issue) => issue.message).join('; ')
        : error instanceof Error
          ? error.message
          : 'The planning engine could not create a plan.'

    task.status = 'failed'
    task.error = message.slice(0, 1000)
    task.summary = `Unable to create a plan: ${message}`
    task.completedAt = new Date()
    await task.save()
    task.response = await buildTaskResponse(task)
    await task.save()
    return task
  }

  if (input.execute) {
    return executeTask(String(task._id), input.businessId)
  }

  return task
}

export const listAgentTasks = async (
  businessId: string,
  limit = 20
) => {
  return AITask.find({ businessId })
    .sort({ createdAt: -1 })
    .limit(Math.min(Math.max(limit, 1), 50))
}

export const getAgentTask = async (
  businessId: string,
  taskId: string
): Promise<AITaskDocument> => {
  if (!mongoose.isValidObjectId(taskId)) {
    throw new AgentTaskError('Invalid task ID', 400)
  }

  const task = await AITask.findOne({ _id: taskId, businessId })

  if (!task) {
    throw new AgentTaskError('AI task not found', 404)
  }

  return task
}

export const getTaskExecutions = async (
  businessId: string,
  taskId: string
) => {
  if (!mongoose.isValidObjectId(taskId)) {
    throw new AgentTaskError('Invalid task ID', 400)
  }

  return AITaskExecution.find({ businessId, taskId }).sort({
    createdAt: 1,
  })
}

export type { AgentTaskResponse }
