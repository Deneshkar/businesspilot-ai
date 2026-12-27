
import Product from '../../models/Product'
import type { CreateProductInput } from './inventory.validation'

export const createProduct = async (
  businessId: string,
  input: CreateProductInput
) => {
  return Product.create({
    ...input,
    businessId,
  })
}

export const getProducts = async (
  businessId: string,
  search?: string
) => {
  const filter: Record<string, unknown> = {
    businessId,
    isActive: true,
  }

  if (search) {
    filter.name = {
      $regex: search,
      $options: 'i',
    }
  }

  return Product.find(filter).sort({ createdAt: -1 })
}

export const updateProduct = async (
  businessId: string,
  productId: string,
  input: Record<string, unknown>
) => {
  return Product.findOneAndUpdate(
    {
      _id: productId,
      businessId,
      isActive: true,
    },
    { $set: input },
    { new: true, runValidators: true }
  )
}

export const updateStock = async (
  businessId: string,
  productId: string,
  quantity: number
) => {
  return Product.findOneAndUpdate(
    {
      _id: productId,
      businessId,
      isActive: true,
    },
    { $set: { quantity } },
    { new: true, runValidators: true }
  )
}

export const deleteProduct = async (
  businessId: string,
  productId: string
) => {
  return Product.findOneAndUpdate(
    {
      _id: productId,
      businessId,
      isActive: true,
    },
    { $set: { isActive: false } },
    { new: true }
  )
}
