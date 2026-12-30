import api from './api'

export interface Product {
  _id: string
  name: string
  sku: string
  category: string
  brand?: string
  purchasePrice: number
  sellingPrice: number
  quantity: number
  lowStockThreshold: number
  description?: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface CreateProductData {
  name: string
  sku: string
  category: string
  brand?: string
  purchasePrice: number
  sellingPrice: number
  quantity: number
  lowStockThreshold: number
  description?: string
}

export const getProducts = async (): Promise<Product[]> => {
  const response = await api.get('/inventory')
  return response.data.data
}

export const createProduct = async (
  product: CreateProductData
): Promise<Product> => {
  const response = await api.post('/inventory', product)
  return response.data.data
}

export const updateProduct = async (
  id: string,
  product: Partial<CreateProductData>
): Promise<Product> => {
  const response = await api.put(`/inventory/${id}`, product)
  return response.data.data
}

export const updateProductStock = async (
  id: string,
  quantity: number,
  reason: string
): Promise<Product> => {
  const response = await api.patch(`/inventory/${id}/stock`, {
    quantity,
    reason,
  })
  return response.data.data
}

export const deleteProduct = async (id: string): Promise<void> => {
  await api.delete(`/inventory/${id}`)
}