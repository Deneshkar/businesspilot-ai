
import mongoose from 'mongoose'
import Approval from '../../models/Approval'
import Product from '../../models/Product'
import Order from '../../models/Order'

type ApprovalType =
  | 'inventory_stock_adjustment'
  | 'order_status_change'

interface CreateApprovalInput {
  type: ApprovalType
  title: string
  description: string
  risk: 'low' | 'medium' | 'high'
  payload: Record<string, unknown>
}

const EXPIRY_HOURS = 24

const validatePayload = (
  type: ApprovalType,
  payload: Record<string, unknown>
) => {
  if (type === 'inventory_stock_adjustment') {
    const { productId, adjustment } = payload

    if (
      typeof productId !== 'string' ||
      !mongoose.isValidObjectId(productId)
    ) {
      throw new Error('Invalid product ID')
    }

    if (
      typeof adjustment !== 'number' ||
      !Number.isSafeInteger(adjustment) ||
      adjustment === 0
    ) {
      throw new Error('Stock adjustment must be a non-zero integer')
    }

    return
  }

  if (type === 'order_status_change') {
    const { orderId, expectedStatus, targetStatus } = payload

    if (
      typeof orderId !== 'string' ||
      !mongoose.isValidObjectId(orderId)
    ) {
      throw new Error('Invalid order ID')
    }

    const validTransitions: Record<string, string[]> = {
      pending: ['confirmed'],
      confirmed: ['completed'],
    }

    if (
      typeof expectedStatus !== 'string' ||
      typeof targetStatus !== 'string' ||
      !validTransitions[expectedStatus]?.includes(targetStatus)
    ) {
      throw new Error('Unsupported order status transition')
    }
  }
}

export const createApprovalRequest = async (
  businessId: string,
  requestedBy: string,
  input: CreateApprovalInput
) => {
  if (
    !mongoose.isValidObjectId(businessId) ||
    !mongoose.isValidObjectId(requestedBy)
  ) {
    throw new Error('Invalid business or requester ID')
  }

  validatePayload(input.type, input.payload)

  const expiresAt = new Date(
    Date.now() + EXPIRY_HOURS * 60 * 60 * 1000
  )

  return Approval.create({
    businessId,
    requestedBy,
    type: input.type,
    title: input.title,
    description: input.description,
    risk: input.risk,
    payload: input.payload,
    expiresAt,
  })
}

export const getApprovalRequests = async (
  businessId: string
) => {
  const now = new Date()

  // Explicit expiry handling; do not rely on MongoDB TTL timing.
  await Approval.updateMany(
    {
      businessId,
      status: 'pending',
      expiresAt: { $lte: now },
    },
    {
      $set: { status: 'expired' },
    }
  )

  return Approval.find({ businessId })
    .populate('requestedBy', 'name email')
    .populate('reviewedBy', 'name email')
    .sort({ createdAt: -1 })
}

export const rejectApprovalRequest = async (
  businessId: string,
  approvalId: string,
  reviewerId: string
) => {
  if (!mongoose.isValidObjectId(approvalId)) {
    throw new Error('Invalid approval ID')
  }

  const approval = await Approval.findOneAndUpdate(
    {
      _id: approvalId,
      businessId,
      status: 'pending',
      expiresAt: { $gt: new Date() },
    },
    {
      $set: {
        status: 'rejected',
        reviewedBy: reviewerId,
        reviewedAt: new Date(),
      },
    },
    { new: true }
  )

  if (!approval) {
    throw new Error(
      'Approval request not found, expired, or already reviewed'
    )
  }

  return approval
}

export const approveAndExecuteRequest = async (
  businessId: string,
  approvalId: string,
  reviewerId: string
) => {
  if (!mongoose.isValidObjectId(approvalId)) {
    throw new Error('Invalid approval ID')
  }

  // Atomically claim the request. Only one reviewer can claim it.
  const approval = await Approval.findOneAndUpdate(
    {
      _id: approvalId,
      businessId,
      status: 'pending',
      expiresAt: { $gt: new Date() },
    },
    {
      $set: {
        status: 'approved',
        reviewedBy: reviewerId,
        reviewedAt: new Date(),
      },
    },
    { new: true }
  )

  if (!approval) {
    throw new Error(
      'Approval request not found, expired, or already reviewed'
    )
  }

  // Claim approved request for execution.
  const claimedApproval = await Approval.findOneAndUpdate(
    {
      _id: approvalId,
      businessId,
      status: 'approved',
    },
    {
      $set: { status: 'processing' },
    },
    { new: true }
  )

  if (!claimedApproval) {
    throw new Error('Unable to claim approval for execution')
  }

  const session = await mongoose.startSession()

  try {
    await session.withTransaction(async () => {
      const payload = claimedApproval.payload as Record<
        string,
        unknown
      >

      if (
        claimedApproval.type === 'inventory_stock_adjustment'
      ) {
        const productId = String(payload.productId)
        const adjustment = Number(payload.adjustment)

        const stockFilter: Record<string, unknown> = {
          _id: productId,
          businessId,
          isActive: true,
        }

        // Prevent stock from becoming negative.
        if (adjustment < 0) {
          stockFilter.quantity = {
            $gte: Math.abs(adjustment),
          }
        }

        const product = await Product.findOneAndUpdate(
          stockFilter,
          { $inc: { quantity: adjustment } },
          {
            new: true,
            runValidators: true,
            session,
          }
        )

        if (!product) {
          throw new Error(
            'Product not found or insufficient stock for adjustment'
          )
        }

        claimedApproval.executionResult =
          `Stock adjustment executed successfully. ` +
          `New quantity: ${product.quantity}`
      } else if (
        claimedApproval.type === 'order_status_change'
      ) {
        const orderId = String(payload.orderId)
        const expectedStatus = String(payload.expectedStatus)
        const targetStatus = String(payload.targetStatus)

        // Find the order inside the transaction.
const order = await Order.findById(orderId).session(session)

if (
  !order ||
  order.businessId.toString() !== businessId ||
  order.status !== expectedStatus
) {
  throw new Error(
    'Order not found or its status has changed since the request'
  )
}

order.status = targetStatus as
  | 'pending'
  | 'confirmed'
  | 'completed'
  | 'cancelled'

await order.save({ session })

        claimedApproval.executionResult =
          `Order status successfully changed from ` +
          `${expectedStatus} to ${targetStatus}`
      } else {
        throw new Error('Unsupported approval operation')
      }

      claimedApproval.status = 'executed'
      claimedApproval.executedAt = new Date()

      await claimedApproval.save({ session })
    })

    return claimedApproval
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Approval execution failed'

    await Approval.updateOne(
      {
        _id: approvalId,
        businessId,
        status: 'processing',
      },
      {
        $set: {
          status: 'failed',
          executionResult: message,
        },
      }
    )

    throw error
  } finally {
    await session.endSession()
  }
}
