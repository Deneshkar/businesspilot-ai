import mongoose from 'mongoose'
import Product from '../../models/Product'
import StockMovement from '../../models/StockMovement'
import { emitLowStockAlertIfNeeded } from '../automation/automation.service'
import type { CreateProductInput } from './inventory.validation'

export const createProduct = async (
  businessId: string,
  input: CreateProductInput,
  recordedBy?: string
) => {
  const product = await Product.create({
    ...input,
    businessId,
  })

  if (product.quantity > 0) {
    await StockMovement.create({
      businessId,
      productId: product._id,
      productName: product.name,
      sku: product.sku,
      type: 'addition',
      quantity: product.quantity,
      previousQuantity: 0,
      newQuantity: product.quantity,
      reason: 'product_created',
      recordedBy,
    })
  }

  return product
}

export const getStockMovements = async (
  businessId: string,
  productId?: string
) => {
  const filter: Record<string, unknown> = { businessId }

  if (productId) {
    filter.productId = productId
  }

  return StockMovement.find(filter)
    .populate('recordedBy', 'name email')
    .sort({ createdAt: -1 })
    .limit(200)
}

export const auditInventory = async (businessId: string) => {
  const [products, movementSums] = await Promise.all([
    Product.find({ businessId, isActive: true }).select(
      'name sku quantity'
    ),
    StockMovement.aggregate([
      {
        $match: {
          businessId: new mongoose.Types.ObjectId(businessId),
        },
      },
      {
        $group: {
          _id: '$productId',
          netChange: {
            $sum: { $subtract: ['$newQuantity', '$previousQuantity'] },
          },
          movementCount: { $sum: 1 },
        },
      },
    ]),
  ])

  const sumsByProduct = new Map(
    movementSums.map((row) => [String(row._id), row])
  )

  const discrepancies = products
    .map((product) => {
      const movement = sumsByProduct.get(String(product._id))
      const expectedQuantity = movement?.netChange ?? 0

      return {
        productId: String(product._id),
        name: product.name,
        sku: product.sku,
        recordedQuantity: product.quantity,
        expectedQuantity,
        movementCount: movement?.movementCount ?? 0,
        matches: product.quantity === expectedQuantity,
      }
    })
    .filter((entry) => !entry.matches)

  return {
    checked: products.length,
    discrepancies,
    consistent: discrepancies.length === 0,
  }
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
  quantity: number,
  reason: string,
  recordedBy?: string
) => {
  if (!Number.isSafeInteger(quantity) || quantity < 0) {
    throw new Error('Stock quantity must be a non-negative integer')
  }

  const product = await Product.findOne({
    _id: productId,
    businessId,
    isActive: true,
  })

  if (!product) {
    throw new Error('Product not found')
  }

  const previousQuantity = product.quantity

  if (quantity === previousQuantity) {
    return product
  }

  // Compare-and-set to prevent concurrent updates from overwriting each other.
  const updated = await Product.findOneAndUpdate(
    {
      _id: productId,
      businessId,
      isActive: true,
      quantity: previousQuantity,
    },
    { $set: { quantity } },
    { new: true, runValidators: true }
  )

  if (!updated) {
    throw new Error(
      'Stock was modified concurrently. Please retry the operation.'
    )
  }

  await StockMovement.create({
    businessId,
    productId,
    productName: product.name,
    sku: product.sku,
    type: 'adjustment',
    quantity: Math.abs(quantity - previousQuantity),
    previousQuantity,
    newQuantity: updated.quantity,
    reason,
    recordedBy,
  })

  await emitLowStockAlertIfNeeded(businessId, updated)

  return updated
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