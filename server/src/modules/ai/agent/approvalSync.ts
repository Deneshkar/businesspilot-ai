import mongoose from 'mongoose'

import AITask from '../../../models/AITask'
import { createAIActivity } from '../aiActivity.service'

interface ApprovalLike {
  _id: unknown
  businessId: unknown
  payload: unknown
  status?: string
  title?: string
  executionResult?: string | null
  requestedBy?: unknown
  reviewedBy?: unknown
}

export type ApprovalOutcome = 'approved' | 'rejected' | 'failed'

export const syncTaskAfterApproval = async (
  approval: ApprovalLike,
  outcome: ApprovalOutcome,
  message?: string
): Promise<void> => {
  const payload = (approval.payload ?? {}) as Record<string, unknown>
  const taskId = payload.taskId
  const stepId = typeof payload.stepId === 'string' ? payload.stepId : null

  if (typeof taskId !== 'string' || !mongoose.isValidObjectId(taskId)) {
    return
  }

  const task = await AITask.findOne({
    _id: taskId,
    businessId: String(approval.businessId),
  })

  if (!task) {
    return
  }

  const step = stepId
    ? task.plan.find((item) => item.stepId === stepId)
    : undefined

  if (step) {
    if (outcome === 'approved') {
      const existing =
        step.result && typeof step.result === 'object'
          ? (step.result as Record<string, unknown>)
          : {}
      step.status = 'completed'
      step.error = null
      step.result = {
        ...existing,
        approvalId: String(approval._id),
        approvalStatus: approval.status ?? 'executed',
        executionResult:
          message ?? approval.executionResult ?? null,
      }
      step.completedAt = new Date()
    } else {
      step.status = 'failed'
      step.error =
        outcome === 'rejected'
          ? 'Approval request was rejected by the reviewer.'
          : message ?? 'Approval execution failed.'
      step.completedAt = new Date()
    }
  }

  const anyAwaiting = task.plan.some(
    (item) => item.status === 'awaiting_approval'
  )
  const anyFailed = task.plan.some((item) => item.status === 'failed')
  const anyPending = task.plan.some(
    (item) => item.status === 'pending' || item.status === 'running'
  )

  if (outcome === 'rejected') {
    task.status = 'rejected'
    task.error = 'Approval request was rejected by the reviewer.'
  } else if (anyFailed) {
    task.status = 'failed'
    task.error =
      task.plan.find((item) => item.status === 'failed')?.error ??
      message ??
      'Approval execution failed.'
  } else if (anyAwaiting) {
    task.status = 'awaiting_approval'
  } else if (anyPending) {
    task.status = 'pending'
  } else {
    task.status = 'completed'
  }

  if (['completed', 'failed', 'rejected', 'cancelled'].includes(task.status)) {
    task.completedAt = new Date()
  }

  task.response = null
  await task.save()

  const actorId =
    (approval.reviewedBy ?? approval.requestedBy) as
      | mongoose.Types.ObjectId
      | string
      | undefined

  if (actorId) {
    try {
      await createAIActivity({
        businessId: String(approval.businessId),
        userId: String(actorId),
        action: `approval_${outcome}`,
        description: `Approval "${approval.title ?? String(approval._id)}" was ${outcome}.`,
        status: outcome === 'approved' ? 'success' : 'failed',
        taskId,
        stepId,
        risk: 'high',
      })
    } catch (error) {
      console.error('Approval activity logging error:', error)
    }
  }
}
