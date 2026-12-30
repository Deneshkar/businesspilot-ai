import mongoose from 'mongoose'
import Order from '../../models/Order'
import Product from '../../models/Product'
import Customer from '../../models/Customer'
import StockMovement from '../../models/StockMovement'
import {
  emitNewOrderEvent,
  emitPaymentEvent,
  emitLowStockAlertIfNeeded,
} from '../automation/automation.service'
import type { CreateOrderInput } from './orders.validation'
import OrderCounter from '../../models/OrderCounter'

export const createOrder = async (
  businessId: string,
  input: CreateOrderInput,
  recordedBy?: string
) => {
  const dateKey = new Date().toISOString().slice(0, 10)

  // Ensure the daily counter exists before starting the transaction.
  try {
    await OrderCounter.updateOne(
      { businessId, dateKey },
      { $setOnInsert: { sequence: 0 } },
      { upsert: true }
    )
  } catch (error) {
    // Another request may have created the same counter simultaneously.
    if ((error as { code?: number }).code !== 11000) {
      throw error
    }
  }

  const session = await mongoose.startSession()

  try {
    let createdOrder: unknown = null

    await session.withTransaction(async () => {
      const customer = await Customer.findOne({
        _id: input.customerId,
        businessId,
        isActive: true,
      }).session(session)

      if (!customer) {
        throw new Error('Customer not found')
      }

      // Aggregate quantities for the same product across items
      const itemQuantityMap = new Map<string, number>()
      for (const item of input.items) {
        const existing = itemQuantityMap.get(item.productId) || 0
        itemQuantityMap.set(item.productId, existing + item.quantity)
      }

      const orderItems = []
      let totalAmount = 0

      for (const [productId, quantity] of itemQuantityMap) {
        const product = await Product.findOne({
          _id: productId,
          businessId,
          isActive: true,
        }).session(session)

        if (!product) {
          throw new Error(
            `Product unavailable or insufficient stock: ${productId}`
          )
        }

        if (product.quantity < quantity) {
          throw new Error(
            `Product unavailable or insufficient stock: ${product.name}`
          )
        }

        const subtotal = product.sellingPrice * quantity
        totalAmount += subtotal

        orderItems.push({
          productId,
          productName: product.name,
          sku: product.sku,
          quantity,
          unitPrice: product.sellingPrice,
          subtotal,
        })
      }

      const counter = await OrderCounter.findOneAndUpdate(
        { businessId, dateKey },
        { $inc: { sequence: 1 } },
        {
          new: true,
          upsert: false,
          session,
        }
      )

      if (!counter) {
        throw new Error('Failed to generate order number')
      }

      const orderNumber = `ORD-${dateKey.replace(/-/g, '')}-${String(
        counter.sequence
      ).padStart(5, '0')}`

      const orders = await Order.create(
        [{
          businessId,
          customerId: customer._id,
          orderNumber,
          items: orderItems,
          totalAmount,
          notes: input.notes,
          statusHistory: [
            {
              status: 'pending',
              changedBy: recordedBy,
              changedAt: new Date(),
              note: 'Order created',
            },
          ],
        }],
        { session }
      )

      createdOrder = orders[0]

      // Deduct stock for all items atomically
      for (const item of orderItems) {
        const currentProduct = await Product.findOne({
          _id: item.productId,
          businessId,
        }).session(session)

        const previousQuantity = currentProduct?.quantity ?? item.quantity

        const stockUpdate = await Product.updateOne(
          {
            _id: item.productId,
            businessId,
            quantity: { $gte: item.quantity },
          },
          {
            $inc: { quantity: -item.quantity },
          },
          { session }
        )

        if (stockUpdate.modifiedCount !== 1) {
          throw new Error('Insufficient stock during order creation')
        }

        // Record stock movement
        await StockMovement.create(
          [{
            businessId,
            productId: item.productId,
            productName: item.productName,
            sku: item.sku,
            type: 'deduction',
            quantity: item.quantity,
            previousQuantity,
            newQuantity: previousQuantity - item.quantity,
            reason: 'order_creation',
            recordedBy,
          }],
          { session }
        )
      }
    })

    // Emit automation events after the transaction commits.
    if (createdOrder) {
      const order = createdOrder as {
        _id: unknown
        orderNumber: string
        totalAmount: number
      }

      try {
        await emitNewOrderEvent(businessId, order)

        for (const item of input.items) {
          const product = await Product.findOne({
            _id: item.productId,
            businessId,
          }).select('name sku quantity lowStockThreshold')

          if (product) {
            await emitLowStockAlertIfNeeded(businessId, product)
          }
        }
      } catch (error) {
        console.error('Order automation event error:', error)
      }
    }

    return createdOrder
  } finally {
    await session.endSession()
  }
}

export const getOrders = async (businessId: string) => {
  return Order.find({ businessId })
    .populate('customerId', 'name email phone')
    .sort({ createdAt: -1 })
}

export const getOrderPayments = async (
  businessId: string,
  orderId: string
) => {
  return Order.findOne({
    _id: orderId,
    businessId,
  }).select('orderNumber totalAmount amountPaid paymentStatus payments')
}

const ALLOWED_STATUS_TRANSITIONS: Record<string, string[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
}

export const updateOrderStatus = async (
  businessId: string,
  orderId: string,
  status: string,
  recordedBy?: string
) => {
  const session = await mongoose.startSession()

  try {
    let result: unknown = null

    await session.withTransaction(async () => {
      const order = await Order.findOne({
        _id: orderId,
        businessId,
      }).session(session)

      if (!order) {
        throw new Error('Order not found')
      }

      const allowedTransitions =
        ALLOWED_STATUS_TRANSITIONS[order.status] ?? []

      if (!allowedTransitions.includes(status)) {
        throw new Error(
          `Invalid order status transition from ${order.status} to ${status}`
        )
      }

      if (
        status === 'cancelled' &&
        (order.amountPaid > 0 || order.payments.length > 0)
      ) {
        // Policy: payments are never automatically refunded on cancellation.
        // Orders with recorded payments are kept in the ledger and must go
        // through an explicit refund/approval process instead.
        throw new Error(
          'Orders with recorded payments cannot be cancelled without an approved refund process'
        )
      }

      if (status !== 'cancelled') {
        // Normal status update (confirm, complete)
        const updatedOrder = await Order.findOneAndUpdate(
          {
            _id: orderId,
            businessId,
            status: order.status,
          },
          {
            $set: { status },
            $push: {
              statusHistory: {
                status,
                changedBy: recordedBy,
                changedAt: new Date(),
              },
            },
          },
          {
            new: true,
            runValidators: true,
            session,
          }
        )

        if (!updatedOrder) {
          throw new Error('Order status update failed.')
        }

        result = updatedOrder
      } else {
        // Cancellation: restore inventory and update order atomically
        // First, restore every ordered product's quantity
        for (const item of order.items) {
          const currentProduct = await Product.findOne({
            _id: item.productId,
            businessId,
          }).session(session)

          const previousQuantity = currentProduct?.quantity ?? 0

          const stockUpdate = await Product.updateOne(
            {
              _id: item.productId,
              businessId,
            },
            {
              $inc: { quantity: item.quantity },
            },
            { session }
          )

          if (stockUpdate.modifiedCount !== 1) {
            throw new Error(
              `Could not restore stock for product: ${item.productName}`
            )
          }

          // Record stock movements for restoration
          await StockMovement.create(
            [{
              businessId,
              productId: item.productId,
              productName: item.productName,
              sku: item.sku,
              type: 'addition',
              quantity: item.quantity,
              previousQuantity,
              newQuantity: previousQuantity + item.quantity,
              reason: 'order_cancellation',
              recordedBy,
            }],
            { session }
          )
        }

        // Update the order status to cancelled
        const updatedOrder = await Order.findOneAndUpdate(
          {
            _id: order._id,
            businessId,
            status: order.status,
          },
          {
            $set: { status: 'cancelled' },
            $push: {
              statusHistory: {
                status: 'cancelled',
                changedBy: recordedBy,
                changedAt: new Date(),
              },
            },
          },
          {
            new: true,
            runValidators: true,
            session,
          }
        )

        if (!updatedOrder) {
          throw new Error('Order cancellation failed.')
        }

        result = updatedOrder
      }
    })

    return result
  } finally {
    await session.endSession()
  }
}

export const recordOrderPayment = async (
  businessId: string,
  orderId: string,
  userId: string,
  input: {
    amount: number
    method: 'cash' | 'card' | 'bank_transfer'
    reference?: string
  }
) => {
  const session = await mongoose.startSession()

  try {
    let updatedOrder: unknown = null

    await session.withTransaction(async () => {
      const order = await Order.findOne({
        _id: orderId,
        businessId,
        status: { $ne: 'cancelled' },
        paymentStatus: { $ne: 'refunded' },
      }).session(session)

      if (!order) {
        throw new Error('Order not found or not eligible for payment')
      }

      const remaining = order.totalAmount - order.amountPaid

      if (input.amount > remaining) {
        throw new Error(
          `Payment exceeds remaining balance of ${remaining}`
        )
      }

      // Duplicate payment prevention: check for existing payment with same amount + method + reference
      const duplicate = order.payments.find(
        (p: any) =>
          p.amount === input.amount &&
          p.method === input.method &&
          p.reference === input.reference
      )

      if (duplicate) {
        throw new Error('Duplicate payment detected')
      }

      order.payments.push({
        amount: input.amount,
        method: input.method,
        reference: input.reference,
        recordedBy: new mongoose.Types.ObjectId(userId),
        paidAt: new Date(),
      })

      order.amountPaid += input.amount

      order.paymentStatus =
        order.amountPaid >= order.totalAmount
          ? 'paid'
          : 'partially_paid'

      await order.save({ session })

      updatedOrder = order
    })

    // Emit payment event after the transaction commits.
    if (updatedOrder) {
      const order = updatedOrder as {
        _id: unknown
        orderNumber: string
        amountPaid: number
        totalAmount: number
        paymentStatus: string
      }

      try {
        await emitPaymentEvent(
          businessId,
          order,
          input.amount,
          input.method
        )
      } catch (error) {
        console.error('Payment automation event error:', error)
      }
    }

    return updatedOrder
  } finally {
    await session.endSession()
  }
}