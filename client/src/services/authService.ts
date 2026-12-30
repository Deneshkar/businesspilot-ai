
import api from './api'
import type { Permission, Role } from '../config/permissions'

export interface BusinessAccess {
  userId: string
  businessId: string
  role: Role
  permissions: Permission[]
}

interface BusinessAccessResponse {
  success: boolean
  message: string
  data: BusinessAccess
}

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
    'shalora_access_token',
    accessToken
  )

  return response.data.data
}

export const getBusinessAccess = async () => {
  const response = await api.get<BusinessAccessResponse>('/business/me')
  return response.data.data
}

export const logoutUser = () => {
  sessionStorage.removeItem('shalora_access_token')
}
