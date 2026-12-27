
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
