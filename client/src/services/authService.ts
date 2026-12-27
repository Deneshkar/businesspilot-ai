
import api from './api'

export interface RegisterData {
  name: string
  email: string
  password: string
  businessName: string
}

export interface LoginData {
  email: string
  password: string
}

interface AuthResponse {
  success: boolean
  message: string
  data: {
    user: {
      id: string
      name: string
      email: string
    }
    accessToken: string
    refreshToken: string
  }
}

export const registerUser = async (data: RegisterData) => {
  const response = await api.post('/auth/register', data)
  return response.data
}

export const loginUser = async (data: LoginData) => {
  const response = await api.post<AuthResponse>('/auth/login', data)

  const { accessToken } = response.data.data

  sessionStorage.setItem(
    'businesspilot_access_token',
    accessToken
  )

  return response.data.data
}

export const logoutUser = () => {
  sessionStorage.removeItem('businesspilot_access_token')
}
