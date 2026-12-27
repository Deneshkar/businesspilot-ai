import api from './api'

export type AIActivityStatus = 'success' | 'failed' | 'pending'

export interface AIActivity {
  _id: string
  action: string
  description: string
  status: AIActivityStatus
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
