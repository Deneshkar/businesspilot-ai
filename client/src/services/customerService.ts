
import api from './api'

export interface Customer {
  _id: string
  name: string
  email?: string
  phone?: string
  address?: string
  notes?: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface CreateCustomerData {
  name: string
  email?: string
  phone?: string
  address?: string
  notes?: string
}

export const getCustomers = async (): Promise<Customer[]> => {
  const response = await api.get('/customers')
  return response.data.data
}

export const createCustomer = async (
  data: CreateCustomerData
): Promise<Customer> => {
  const response = await api.post('/customers', data)
  return response.data.data
}

export const updateCustomer = async (
  id: string,
  data: Partial<CreateCustomerData>
): Promise<Customer> => {
  const response = await api.put(`/customers/${id}`, data)
  return response.data.data
}

export const deleteCustomer = async (id: string): Promise<void> => {
  await api.delete(`/customers/${id}`)
}
