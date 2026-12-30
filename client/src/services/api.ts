
import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
})

export const FORBIDDEN_EVENT = 'shalora:forbidden'

export interface ForbiddenEventDetail {
  message: string
}

// Attach the access token to authenticated requests.
api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('shalora_access_token')

  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }

  return config
})

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 403) {
      const requestUrl = error.config?.url ?? ''

      if (
        typeof window !== 'undefined' &&
        !requestUrl.includes('/business/me')
      ) {
        window.dispatchEvent(
          new CustomEvent<ForbiddenEventDetail>(FORBIDDEN_EVENT, {
            detail: {
              message: getApiErrorMessage(
                error,
                'You do not have permission to perform this action.'
              ),
            },
          })
        )
      }
    }

    return Promise.reject(error)
  }
)

export const getApiErrorMessage = (
  error: unknown,
  fallback = 'Something went wrong. Please try again.'
) => {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: unknown } | undefined

    if (typeof data?.message === 'string' && data.message.trim()) {
      return data.message
    }

    if (error.code === 'ECONNABORTED') {
      return 'The request timed out. Please try again.'
    }

    if (!error.response) {
      return 'Unable to reach the server. Please try again.'
    }
  }

  if (error instanceof Error && error.message) {
    return error.message
  }

  return fallback
}

export default api
