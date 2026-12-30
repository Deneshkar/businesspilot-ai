
import type { Response } from 'express'
import mongoose from 'mongoose'
import { ZodError } from 'zod'

import type { BusinessRequest } from '../../middleware/business.middleware'

import {
  createOrderSchema,
  updateOrderStatusSchema,
  recordPaymentSchema,
} from './orders.validation'

import * as orderService from './orders.service'

export const create = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const input = createOrderSchema.parse(req.body)

    const order = await orderService.createOrder(
      req.businessId!,
      input,
      req.userId
    )

    return res.status(201).json({
      success: true,
      message: 'Order created successfully',
      data: order,
    })
  } catch (error) {
    if (error instanceof ZodError) {
      return res.status(400).json({
        success: false,
        errors: error.issues,
      })
    }

    if (
      error instanceof Error &&
      (error.message === 'Customer not found' ||
        error.message === 'Insufficient stock' ||
        error.message.startsWith('Product unavailable'))
    ) {
      return res.status(400).json({
        success: false,
        message: error.message,
      })
    }

    console.error('Create order error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to create order',
    })
  }
}

export const list = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const orders = await orderService.getOrders(req.businessId!)

    return res.status(200).json({
      success: true,
      count: orders.length,
      data: orders,
    })
  } catch (error) {
    console.error('Get orders error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve orders',
    })
  }
}

export const updateStatus = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const orderId = String(req.params.id)

    if (!mongoose.isValidObjectId(orderId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid order ID',
      })
    }

    const input = updateOrderStatusSchema.parse(req.body)

    const order = await orderService.updateOrderStatus(
      req.businessId!,
      orderId,
      input.status,
      req.userId
    )

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found',
      })
    }

    return res.status(200).json({
      success: true,
      message: 'Order status updated successfully',
      data: order,
    })
  } catch (error) {
    if (error instanceof ZodError) {
      return res.status(400).json({
        success: false,
        errors: error.issues,
      })
    }

    if (error instanceof Error) {
      if (error.message === 'Order not found') {
        return res.status(404).json({
          success: false,
          message: error.message,
        })
      }

      if (error.message.startsWith('Invalid order status transition')) {
        return res.status(400).json({
          success: false,
          message: error.message,
        })
      }

      if (
        error.message.startsWith(
          'Orders with recorded payments cannot be cancelled'
        )
      ) {
        return res.status(409).json({
          success: false,
          message: error.message,
        })
      }
    }

    console.error('Update order status error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to update order status',
    })
  }
}

export const listPayments = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const orderId = String(req.params.id)

    if (!mongoose.isValidObjectId(orderId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid order ID',
      })
    }

    const order = await orderService.getOrderPayments(
      req.businessId!,
      orderId
    )

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found',
      })
    }

    return res.status(200).json({
      success: true,
      count: order.payments.length,
      data: order,
    })
  } catch (error) {
    console.error('Get order payments error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve payment information',
    })
  }
}

export const recordPayment = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const orderId = String(req.params.id)

    if (!mongoose.isValidObjectId(orderId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid order ID',
      })
    }

    const input = recordPaymentSchema.parse(req.body)

    const order = await orderService.recordOrderPayment(
      req.businessId!,
      orderId,
      req.userId!,
      input
    )

    return res.status(200).json({
      success: true,
      message: 'Payment recorded successfully',
      data: order,
    })
  } catch (error) {
    if (error instanceof ZodError) {
      return res.status(400).json({
        success: false,
        errors: error.issues,
      })
    }

    if (error instanceof Error) {
      if (error.message.includes('Duplicate payment')) {
        return res.status(409).json({
          success: false,
          message: error.message,
        })
      }

      if (
        error.message.includes('Payment exceeds') ||
        error.message.includes('Order not found')
      ) {
        return res.status(400).json({
          success: false,
          message: error.message,
        })
      }
    }

    console.error('Record payment error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to record payment',
    })
  }
}
