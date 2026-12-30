import api from './api'
import type { Permission, Role } from '../config/permissions'

export type EmployeeStatus = 'active' | 'invited' | 'suspended'
export type EmployeeRole = Exclude<Role, 'owner'>

export interface Employee {
  _id: string
  userId: string
  name: string
  email: string
  accountActive: boolean
  role: Role
  status: EmployeeStatus
  permissions: Permission[]
  permissionOverrides: {
    granted: Permission[]
    revoked: Permission[]
  }
  isOwner: boolean
  createdAt: string | null
  updatedAt: string | null
}

export interface CreateEmployeeData {
  name: string
  email: string
  password?: string
  role: EmployeeRole
  status: 'active' | 'invited'
}

export interface UpdateEmployeeData {
  name?: string
  email?: string
  role?: EmployeeRole
}

export interface UpdateEmployeePermissionsData {
  granted: Permission[]
  revoked: Permission[]
}

export const getEmployees = async (): Promise<Employee[]> => {
  const response = await api.get('/employees')
  return response.data.data
}

export const createEmployee = async (
  data: CreateEmployeeData
): Promise<Employee> => {
  const response = await api.post('/employees', data)
  return response.data.data
}

export const updateEmployee = async (
  id: string,
  data: UpdateEmployeeData
): Promise<Employee> => {
  const response = await api.patch(`/employees/${id}`, data)
  return response.data.data
}

export const updateEmployeeStatus = async (
  id: string,
  status: 'active' | 'suspended'
): Promise<Employee> => {
  const response = await api.patch(`/employees/${id}/status`, { status })
  return response.data.data
}

export const updateEmployeePermissions = async (
  id: string,
  data: UpdateEmployeePermissionsData
): Promise<Employee> => {
  const response = await api.patch(`/employees/${id}/permissions`, data)
  return response.data.data
}
