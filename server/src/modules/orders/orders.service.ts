
import mongoose from 'mongoose'
import Order from '../../models/Order'
import Product from '../../models/Product'
import Customer from '../../models/Customer'
import type { CreateOrderInput } from './orders.validation'

export const createOrder = async (
  businessId: string,
  input: CreateOrderInput
) => {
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

      const orderItems = []
      let totalAmount = 0

      for (const item of input.items) {
        const product = await Product.findOne({
          _id: item.productId,
          businessId,
          isActive: true,
          quantity: { $gte: item.quantity },
        }).session(session)

        if (!product) {
          throw new Error(
            `Product unavailable or insufficient stock: ${item.productId}`
          )
        }

        const subtotal = product.sellingPrice * item.quantity
        totalAmount += subtotal

        orderItems.push({
          productId: product._id,
          productName: product.name,
          sku: product.sku,
          quantity: item.quantity,
          unitPrice: product.sellingPrice,
          subtotal,
        })

        const stockUpdate = await Product.updateOne(
          {
            _id: product._id,
            businessId,
            quantity: { $gte: item.quantity },
          },
          {
            $inc: { quantity: -item.quantity },
          },
          { session }
        )

        if (stockUpdate.modifiedCount !== 1) {
          throw new Error('Insufficient stock')
        }
      }

      const orderNumber = `ORD-${Date.now()}`

      const orders = await Order.create(
        [{
          businessId,
          customerId: customer._id,
          orderNumber,
          items: orderItems,
          totalAmount,
          notes: input.notes,
        }],
        { session }
      )

      createdOrder = orders[0]
    })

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

export const updateOrderStatus = async (
  businessId: string,
  orderId: string,
  status: string
) => {
  // Normal status updates (confirm, complete, etc.)
  if (status !== 'cancelled') {
    return Order.findOneAndUpdate(
      {
        _id: orderId,
        businessId,
      },
      {
        $set: { status },
      },
      {
        new: true,
        runValidators: true,
      }
    )
  }

  // Cancellation: restore inventory and update order atomically.
  const session = await mongoose.startSession()

  try {
    let cancelledOrder: unknown = null

    await session.withTransaction(async () => {
      const order = await Order.findOne({
        _id: orderId,
        businessId,
        status: { $in: ['pending', 'confirmed'] },
      }).session(session)

      if (!order) {
        throw new Error(
          'Order not found, already cancelled, or cannot be cancelled.'
        )
      }

      // Restore every ordered product's quantity.
      for (const item of order.items) {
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
      }

      // Update the order only after stock restoration succeeds.
      const updatedOrder = await Order.findOneAndUpdate(
        {
          _id: order._id,
          businessId,
          status: order.status,
        },
        {
          $set: { status: 'cancelled' },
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

      cancelledOrder = updatedOrder
    })

    return cancelledOrder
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

    return updatedOrder
  } finally {
    await session.endSession()
  }
}
