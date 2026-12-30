import mongoose from 'mongoose'
import AIActivity from '../../models/AIActivity'

export type ActivityStatus = 'success' | 'failed' | 'pending'

interface CreateAIActivityInput {
  businessId: string
  userId: string
  action: string
  description: string
  status: ActivityStatus
  requiredPermission?: string | null
  errorCode?: string | null
  taskId?: string | null
  stepId?: string | null
  capability?: string | null
  risk?: string | null
  durationMs?: number | null
}

export const createAIActivity = async ({
  businessId,
  userId,
  action,
  description,
  status,
  requiredPermission = null,
  errorCode = null,
  taskId = null,
  stepId = null,
  capability = null,
  risk = null,
  durationMs = null,
}: CreateAIActivityInput) => {
  return AIActivity.create({
    businessId: new mongoose.Types.ObjectId(businessId),
    userId: new mongoose.Types.ObjectId(userId),
    action,
    description,
    status,
    requiredPermission,
    errorCode,
    taskId: taskId ? new mongoose.Types.ObjectId(taskId) : null,
    stepId,
    capability,
    risk,
    durationMs,
  })
}

export const getRecentAIActivities = async (
  businessId: string,
  limit = 10
) => {
  return AIActivity.find({
    businessId: new mongoose.Types.ObjectId(businessId),
  })
    .sort({ createdAt: -1 })
    .limit(Math.min(Math.max(limit, 1), 20))
    .select(
      'userId action description status requiredPermission errorCode taskId stepId capability risk durationMs createdAt'
    )
    .lean()
}
