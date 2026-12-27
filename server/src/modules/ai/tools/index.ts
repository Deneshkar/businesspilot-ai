
import { z } from 'zod'
import mongoose from 'mongoose'

import Product from '../../../models/Product'
import Customer from '../../../models/Customer'
import Order from '../../../models/Order'

const customerArgsSchema = z.object({
  search: z.string().trim().min(1).max(100),
}).strict()

const orderArgsSchema = z.object({
  limit: z.number().int().min(1).max(20).default(10),
}).strict()

const businessTools = [
  {
    type: 'function' as const,
    function: {
      name: 'get_low_stock_products',
      description:
        'Find active products whose quantity is at or below their low-stock threshold.',
      parameters: {
        type: 'object',
        properties: {},
        required: [],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'search_customers',
      description:
        'Search customers by their name, email or phone number.',
      parameters: {
        type: 'object',
        properties: {
          search: {
            type: 'string',
            description: 'Customer name, email or phone number to search for.',
          },
        },
        required: ['search'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'get_recent_orders',
      description:
        'Retrieve recent orders for the authenticated business.',
      parameters: {
        type: 'object',
        properties: {
          limit: {
            type: 'integer',
            description: 'Number of recent orders to retrieve, from 1 to 20.',
          },
        },
        required: ['limit'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'get_sales_summary',
      description:
        'Retrieve total paid revenue and paid order count for the authenticated business.',
      parameters: {
        type: 'object',
        properties: {},
        required: [],
        additionalProperties: false,
      },
    },
  },
]

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export { businessTools }

export const executeBusinessTool = async (
  toolName: string,
  rawArguments: string,
  businessId: string
): Promise<unknown> => {
  if (!mongoose.isValidObjectId(businessId)) {
    throw new Error('Invalid authenticated business')
  }

  if (toolName === 'get_low_stock_products') {
    const args: unknown = JSON.parse(rawArguments)
    z.object({}).strict().parse(args)

    const products = await Product.find({
      businessId,
      isActive: true,
      $expr: {
        $lte: ['$quantity', '$lowStockThreshold'],
      },
    })
      .select('name sku category brand quantity lowStockThreshold sellingPrice')
      .sort({ quantity: 1 })
      .limit(100)
      .lean()

    return {
      count: products.length,
      products,
    }
  }

  if (toolName === 'search_customers') {
    const args = customerArgsSchema.parse(JSON.parse(rawArguments))
    const search = escapeRegex(args.search)

    const customers = await Customer.find({
      businessId,
      isActive: true,
      $or: [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
      ],
    })
      .select('name email phone address')
      .limit(20)
      .lean()

    return {
      count: customers.length,
      customers,
    }
  }

  if (toolName === 'get_recent_orders') {
    const args = orderArgsSchema.parse(JSON.parse(rawArguments))

    const orders = await Order.find({ businessId })
      .populate('customerId', 'name email')
      .select('orderNumber customerId items totalAmount status paymentStatus createdAt')
      .sort({ createdAt: -1 })
      .limit(args.limit)
      .lean()

    return {
      count: orders.length,
      orders,
    }
  }

  if (toolName === 'get_sales_summary') {
    const args: unknown = JSON.parse(rawArguments)
    z.object({}).strict().parse(args)

    const result = await Order.aggregate([
      {
        $match: {
          businessId: new mongoose.Types.ObjectId(businessId),
          paymentStatus: 'paid',
          status: { $ne: 'cancelled' },
        },
      },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: '$totalAmount' },
          paidOrderCount: { $sum: 1 },
        },
      },
    ])

    return {
      totalRevenue: result[0]?.totalRevenue ?? 0,
      paidOrderCount: result[0]?.paidOrderCount ?? 0,
      currency: 'LKR',
    }
  }

  throw new Error(`Unknown business tool: ${toolName}`)
}
