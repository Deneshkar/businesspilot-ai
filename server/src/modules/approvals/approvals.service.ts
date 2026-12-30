
import mongoose from 'mongoose'
import Approval from '../../models/Approval'
import Membership from '../../models/Membership'
import Product from '../../models/Product'
import Order from '../../models/Order'
import StockMovement from '../../models/StockMovement'
import {
  PERMISSIONS,
  type Permission,
  type Role,
} from '../../config/permissions'
import {
  isApprovalReviewerRole,
  resolvePermissions,
} from '../../utils/permissions'
import { ForbiddenError } from '../../utils/errors'
import { emitApprovalEvent } from '../automation/automation.service'
import { syncTaskAfterApproval } from '../ai/agent/approvalSync'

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

const assertApprovalReviewer = async (
  businessId: string,
  reviewerId: string,
  requiredPermission: Permission
) => {
  if (
    !mongoose.isValidObjectId(businessId) ||
    !mongoose.isValidObjectId(reviewerId)
  ) {
    throw new ForbiddenError('Invalid business or reviewer identity')
  }

  const membership = await Membership.findOne({
    userId: reviewerId,
    businessId,
    status: 'active',
  })

  if (!membership) {
    throw new ForbiddenError('Active business membership required')
  }

  const role = membership.role as Role

  if (!isApprovalReviewerRole(role)) {
    throw new ForbiddenError(
      'Only business owners and admins can review approval requests'
    )
  }

  const permissions = resolvePermissions(
    role,
    membership.permissionOverrides
  )

  if (!permissions.includes(requiredPermission)) {
    throw new ForbiddenError(
      'You do not have permission to review approval requests'
    )
  }
}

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

  const approval = await Approval.create({
    businessId,
    requestedBy,
    type: input.type,
    title: input.title,
    description: input.description,
    risk: input.risk,
    payload: input.payload,
    expiresAt,
  })

  try {
    await emitApprovalEvent(businessId, {
      _id: approval._id,
      type: approval.type,
      title: approval.title,
      risk: approval.risk,
    })
  } catch (eventError) {
    console.error('Approval automation event error:', eventError)
  }

  return approval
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

  await assertApprovalReviewer(
    businessId,
    reviewerId,
    PERMISSIONS.APPROVALS_REJECT
  )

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

  await syncTaskAfterApproval(approval, 'rejected')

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

  await assertApprovalReviewer(
    businessId,
    reviewerId,
    PERMISSIONS.APPROVALS_APPROVE
  )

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

        await StockMovement.create(
          [
            {
              businessId,
              productId: product._id,
              productName: product.name,
              sku: product.sku,
              type: 'adjustment',
              quantity: Math.abs(adjustment),
              previousQuantity: product.quantity - adjustment,
              newQuantity: product.quantity,
              reason: 'approval_stock_adjustment',
              recordedBy: reviewerId,
              notes: `Approved stock adjustment (${adjustment > 0 ? '+' : ''}${adjustment})`,
            },
          ],
          { session }
        )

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

order.statusHistory.push({
  status: targetStatus as
    | 'pending'
    | 'confirmed'
    | 'completed'
    | 'cancelled',
  changedBy: reviewerId,
  changedAt: new Date(),
  note: 'Approved via approval request',
})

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

    try {
      await syncTaskAfterApproval(
        claimedApproval,
        'approved',
        claimedApproval.executionResult ?? undefined
      )
    } catch (syncError) {
      console.error('AI task approval sync error:', syncError)
    }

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

    try {
      await syncTaskAfterApproval(
        {
          _id: approval._id,
          businessId: approval.businessId,
          payload: approval.payload,
          status: 'failed',
          title: approval.title,
          executionResult: message,
          requestedBy: approval.requestedBy,
          reviewedBy: approval.reviewedBy,
        },
        'failed',
        message
      )
    } catch (syncError) {
      console.error('AI task approval sync error:', syncError)
    }

    throw error
  } finally {
    await session.endSession()
  }
}
