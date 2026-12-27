
import mongoose from 'mongoose'
import AIActivity from '../../models/AIActivity'

type ActivityStatus = 'success' | 'failed' | 'pending'

export const createAIActivity = async (
  businessId: string,
  userId: string,
  action: string,
  description: string,
  status: ActivityStatus
) => {
  return AIActivity.create({
    businessId: new mongoose.Types.ObjectId(businessId),
    userId: new mongoose.Types.ObjectId(userId),
    action,
    description,
    status,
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
    .select('action description status createdAt')
    .lean()
}
