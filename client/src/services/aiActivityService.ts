import api from './api'

export type AIActivityStatus = 'success' | 'failed' | 'pending'

export interface AIActivity {
  _id: string
  userId?: string
  action: string
  description: string
  status: AIActivityStatus
  requiredPermission?: string | null
  errorCode?: string | null
  taskId?: string | null
  stepId?: string | null
  capability?: string | null
  risk?: 'low' | 'medium' | 'high' | null
  durationMs?: number | null
  createdAt: string
}

export const getRecentAIActivities = async (
  limit = 10
): Promise<AIActivity[]> => {
  const response = await api.get('/ai/activity', {
    params: { limit },
  })

  return response.data.data
}
