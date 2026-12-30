
import type { Response } from 'express'
import { ZodError } from 'zod'
import mongoose from 'mongoose'

import type { BusinessRequest } from '../../middleware/business.middleware'

import {
  createProductSchema,
  updateProductSchema,
  updateStockSchema,
} from './inventory.validation'

import * as inventoryService from './inventory.service'

export const create = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const input = createProductSchema.parse(req.body)

    const product = await inventoryService.createProduct(
      req.businessId!,
      input,
      req.userId
    )

    return res.status(201).json({
      success: true,
      message: 'Product created successfully',
      data: product,
    })
  } catch (error) {
    if (error instanceof ZodError) {
      return res.status(400).json({
        success: false,
        message: 'Invalid product information',
        errors: error.issues,
      })
    }

    if (
      error instanceof Error &&
      'code' in error &&
      error.code === 11000
    ) {
      return res.status(409).json({
        success: false,
        message: 'This SKU already exists in your business',
      })
    }

    console.error('Create product error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to create product',
    })
  }
}

export const list = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const search =
      typeof req.query.search === 'string'
        ? req.query.search
        : undefined

    const products = await inventoryService.getProducts(
      req.businessId!,
      search
    )

    return res.status(200).json({
      success: true,
      count: products.length,
      data: products,
    })
  } catch (error) {
    console.error('Get products error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve products',
    })
  }
}

export const update = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const productId = String(req.params.id)

    if (!mongoose.isValidObjectId(productId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid product ID',
      })
    }

    const input = updateProductSchema.parse(req.body)

    const product = await inventoryService.updateProduct(
      req.businessId!,
      productId,
      input
    )

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found',
      })
    }

    return res.status(200).json({
      success: true,
      message: 'Product updated successfully',
      data: product,
    })
  } catch (error) {
    if (error instanceof ZodError) {
      return res.status(400).json({
        success: false,
        message: 'Invalid product information',
        errors: error.issues,
      })
    }

    console.error('Update product error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to update product',
    })
  }
}

export const stock = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const productId = String(req.params.id)

    if (!mongoose.isValidObjectId(productId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid product ID',
      })
    }

    const input = updateStockSchema.parse(req.body)

    const product = await inventoryService.updateStock(
      req.businessId!,
      productId,
      input.quantity,
      input.reason,
      input.recordedBy ?? req.userId
    )

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found',
      })
    }

    return res.status(200).json({
      success: true,
      message: 'Stock updated successfully',
      data: product,
    })
  } catch (error) {
    if (error instanceof ZodError) {
      return res.status(400).json({
        success: false,
        message: 'Invalid stock information',
        errors: error.issues,
      })
    }

    console.error('Update stock error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to update stock',
    })
  }
}

export const remove = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const productId = String(req.params.id)

    if (!mongoose.isValidObjectId(productId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid product ID',
      })
    }

    const product = await inventoryService.deleteProduct(
      req.businessId!,
      productId
    )

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found',
      })
    }

    return res.status(200).json({
      success: true,
      message: 'Product archived successfully',
    })
  } catch (error) {
    console.error('Delete product error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to archive product',
    })
  }
}

export const movements = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const productId = String(req.params.id)

    if (!mongoose.isValidObjectId(productId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid product ID',
      })
    }

    const history = await inventoryService.getStockMovements(
      req.businessId!,
      productId
    )

    return res.status(200).json({
      success: true,
      count: history.length,
      data: history,
    })
  } catch (error) {
    console.error('Get stock movements error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve stock movement history',
    })
  }
}

export const audit = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const result = await inventoryService.auditInventory(
      req.businessId!
    )

    return res.status(200).json({
      success: true,
      data: result,
    })
  } catch (error) {
    console.error('Inventory audit error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to run inventory audit',
    })
  }
}
