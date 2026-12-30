
import { z } from 'zod'
import mongoose from 'mongoose'

import Product from '../../../models/Product'
import Customer from '../../../models/Customer'
import Order from '../../../models/Order'
import type { Permission } from '../../../config/permissions'
import { createApprovalRequest } from '../../approvals/approvals.service'
import { assertToolAuthorized } from './toolAuthorization'
import { getToolPermission } from './toolPermissions'
import { getBusinessIntelligenceOverview } from '../../business-intelligence/business-intelligence.service'
import { getSalesAnalytics } from '../../business-intelligence/analytics/salesAnalytics.service'

const customerArgsSchema = z.object({
  search: z.string().trim().min(1).max(100),
}).strict()

const orderArgsSchema = z.object({
  limit: z.number().int().min(1).max(20).default(10),
}).strict()

const inventoryArgsSchema = z.object({
  search: z.string().trim().max(100).optional(),
  limit: z.number().int().min(1).max(100).default(50),
}).strict()

const stockAdjustmentArgsSchema = z.object({
  productName: z.string().trim().min(1).max(150),
  adjustment: z.number().int().min(-100000).max(100000).refine(
    (value) => value !== 0,
    'Adjustment cannot be zero'
  ),
}).strict()

const orderStatusArgsSchema = z.object({
  orderId: z.string().regex(/^[a-f\d]{24}$/i),
  targetStatus: z.enum(['confirmed', 'completed']),
}).strict()

const toolArgumentSchemas: Record<string, z.ZodTypeAny> = {
  get_low_stock_products: z.object({}).strict(),
  get_inventory_products: inventoryArgsSchema,
  search_customers: customerArgsSchema,
  get_recent_orders: orderArgsSchema,
  get_sales_summary: z.object({}).strict(),
  get_business_intelligence: z.object({}).strict(),
  request_stock_adjustment: stockAdjustmentArgsSchema,
  request_order_status_change: orderStatusArgsSchema,
}

export const validateToolArguments = (
  toolName: string,
  args: unknown
): unknown => {
  const schema = toolArgumentSchemas[toolName]

  if (!schema) {
    throw new Error(`Unknown business tool: ${toolName}`)
  }

  return schema.parse(args)
}

export interface ToolExecutionContext {
  taskId?: string
  stepId?: string
}

const businessTools = [
  {
    type: 'function' as const,
    function: {
      name: 'get_low_stock_products',
      description: 'Find active products whose quantity is at or below their low-stock threshold.',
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
      name: 'get_inventory_products',
      description:
        'Retrieve active inventory products for the authenticated business. Use this for requests to show all products, browse inventory, find products, or search by product name, SKU, category or brand.',
      parameters: {
        type: 'object',
        properties: {
          search: {
            type: 'string',
            description: 'Optional search term for product name, SKU, category or brand.',
          },
          limit: {
            type: 'integer',
            description: 'Maximum number of products to return, up to 100.',
          },
        },
        required: [],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'search_customers',
      description: 'Search customers by their name, email or phone number.',
      parameters: {
        type: 'object',
        properties: {
          search: { type: 'string' },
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
      description: 'Retrieve recent orders for the authenticated business.',
      parameters: {
        type: 'object',
        properties: {
          limit: { type: 'integer' },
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
      description: 'Retrieve total paid revenue and paid order count.',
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
      name: 'get_business_intelligence',
      description:
        'Retrieve grounded business intelligence: paid sales performance, inventory demand and reorder needs, customer retention, monthly forecast, recommendations and active anomaly review alerts.',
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
      name: 'request_stock_adjustment',
      description:
        'Create a pending approval request to increase or decrease stock. Identify the product using its exact product name from inventory results. The backend will find the product automatically. This tool does not change stock.',
      parameters: {
        type: 'object',
        properties: {
          productName: {
            type: 'string',
            description: 'Exact product name as returned by the inventory tools.',
          },
          adjustment: {
            type: 'integer',
            description: 'Positive to increase stock, negative to decrease stock.',
          },
        },
        required: ['productName', 'adjustment'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'request_order_status_change',
      description:
        'Create a pending approval request to confirm a pending order or complete a confirmed order. This does not change the order status.',
      parameters: {
        type: 'object',
        properties: {
          orderId: {
            type: 'string',
            description: 'The exact MongoDB order ID.',
          },
          targetStatus: {
            type: 'string',
            enum: ['confirmed', 'completed'],
          },
        },
        required: ['orderId', 'targetStatus'],
        additionalProperties: false,
      },
    },
  },
]

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export { businessTools }

export const getAuthorizedBusinessTools = (
  permissions: readonly Permission[]
) => {
  const permissionSet = new Set(permissions)

  return businessTools.filter((tool) => {
    const requiredPermission = getToolPermission(tool.function.name)

    return (
      requiredPermission !== null &&
      permissionSet.has(requiredPermission)
    )
  })
}

export const executeBusinessTool = async (
  toolName: string,
  rawArguments: string,
  businessId: string,
  userId: string,
  context?: ToolExecutionContext
): Promise<unknown> => {
  await assertToolAuthorized(toolName, businessId, userId)

  const parsedArguments: unknown = JSON.parse(rawArguments)

  if (toolName === 'get_low_stock_products') {
    z.object({}).strict().parse(parsedArguments)

    const products = await Product.find({
      businessId,
      isActive: true,
      $expr: { $lte: ['$quantity', '$lowStockThreshold'] },
    })
      .select('name sku category brand quantity lowStockThreshold sellingPrice')
      .sort({ quantity: 1 })
      .limit(100)
      .lean()

    const enriched = products.map((product) => ({
      ...product,
      suggestedRestock: Math.max(
        (product.lowStockThreshold ?? 0) - (product.quantity ?? 0),
        1
      ),
    }))

    return { count: enriched.length, products: enriched }
  }

  if (toolName === 'get_inventory_products') {
    const args = inventoryArgsSchema.parse(parsedArguments)

    const filter: Record<string, unknown> = {
      businessId,
      isActive: true,
    }

    if (args.search) {
      const search = escapeRegex(args.search)

      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { sku: { $regex: search, $options: 'i' } },
        { category: { $regex: search, $options: 'i' } },
        { brand: { $regex: search, $options: 'i' } },
      ]
    }

    const products = await Product.find(filter)
      .select(
        'name sku category brand purchasePrice sellingPrice quantity lowStockThreshold description'
      )
      .sort({ name: 1 })
      .limit(args.limit)
      .lean()

    return {
      count: products.length,
      products,
    }
  }

  if (toolName === 'search_customers') {
    const args = customerArgsSchema.parse(parsedArguments)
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

    return { count: customers.length, customers }
  }

  if (toolName === 'get_recent_orders') {
    const args = orderArgsSchema.parse(parsedArguments)

    const orders = await Order.find({ businessId })
      .populate('customerId', 'name email')
      .select('orderNumber customerId items totalAmount status paymentStatus createdAt')
      .sort({ createdAt: -1 })
      .limit(args.limit)
      .lean()

    return { count: orders.length, orders }
  }

  if (toolName === 'get_sales_summary') {
    z.object({}).strict().parse(parsedArguments)
    const analytics = await getSalesAnalytics(businessId, { period: '30d' })

    return {
      ...analytics.summary,
      range: analytics.range,
      currency: 'LKR',
    }
  }

  if (toolName === 'get_business_intelligence') {
    z.object({}).strict().parse(parsedArguments)
    return getBusinessIntelligenceOverview(businessId, {
      period: '30d',
      includeContacts: false,
    })
  }

  if (toolName === 'request_stock_adjustment') {
    const args = stockAdjustmentArgsSchema.parse(parsedArguments)

    const product = await Product.findOne({
      businessId,
      isActive: true,
      name: {
        $regex: `^${escapeRegex(args.productName)}$`,
        $options: 'i',
      },
    }).select('name sku quantity lowStockThreshold')

    if (!product) {
      throw new Error(
        `Product "${args.productName}" was not found in your inventory.`
      )
    }

    const newQuantity = product.quantity + args.adjustment

    if (newQuantity < 0) {
      throw new Error(
        'This adjustment would make the product stock negative.'
      )
    }

    const risk =
      Math.abs(args.adjustment) >= 50 ? 'high' :
      Math.abs(args.adjustment) >= 10 ? 'medium' : 'low'

    const approval = await createApprovalRequest(
      businessId,
      userId,
      {
        type: 'inventory_stock_adjustment',
        title: `Stock adjustment: ${product.name}`,
        description:
          `${args.adjustment > 0 ? 'Increase' : 'Decrease'} stock for ${product.name} (${product.sku}) by ${Math.abs(args.adjustment)} units.`,
        risk,
        payload: {
          productId: product._id.toString(),
          adjustment: args.adjustment,
          ...(context?.taskId ? { taskId: context.taskId } : {}),
          ...(context?.stepId ? { stepId: context.stepId } : {}),
        },
      }
    )

    return {
      success: true,
      message: 'Approval request created successfully. Stock has not been changed.',
      approvalId: String(approval._id),
      product: {
        name: product.name,
        sku: product.sku,
        currentQuantity: product.quantity,
        proposedQuantity: newQuantity,
        adjustment: args.adjustment,
      },
      status: approval.status,
    }
  }

  if (toolName === 'request_order_status_change') {
    const args = orderStatusArgsSchema.parse(parsedArguments)

    const order = await Order.findOne({
      _id: args.orderId,
      businessId,
    }).select('orderNumber status')

    if (!order) {
      throw new Error('Order not found in this business')
    }

    const allowedTransition =
      (order.status === 'pending' && args.targetStatus === 'confirmed') ||
      (order.status === 'confirmed' && args.targetStatus === 'completed')

    if (!allowedTransition) {
      throw new Error(
        `Cannot change order ${order.orderNumber} from ${order.status} to ${args.targetStatus}`
      )
    }

    const approval = await createApprovalRequest(
      businessId,
      userId,
      {
        type: 'order_status_change',
        title: `Change order ${order.orderNumber} status`,
        description:
          `Request to change order ${order.orderNumber} from ${order.status} to ${args.targetStatus}.`,
        risk: 'medium',
        payload: {
          orderId: order._id.toString(),
          expectedStatus: order.status,
          targetStatus: args.targetStatus,
          ...(context?.taskId ? { taskId: context.taskId } : {}),
          ...(context?.stepId ? { stepId: context.stepId } : {}),
        },
      }
    )

    return {
      success: true,
      message: 'Order status approval request created. The order has not been changed.',
      approvalId: String(approval._id),
      orderNumber: order.orderNumber,
      currentStatus: order.status,
      proposedStatus: args.targetStatus,
      status: approval.status,
    }
  }

  throw new Error(`Unknown business tool: ${toolName}`)
}
