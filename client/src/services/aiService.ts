
import api from './api'

export interface AIChatResponse {
  success: boolean
  message: string
  data: {
    response: string
  }
}

export const sendAIMessage = async (
  message: string
): Promise<string> => {
  const response = await api.post<AIChatResponse>('/ai/chat', {
    message,
  })

  return response.data.data.response
}
