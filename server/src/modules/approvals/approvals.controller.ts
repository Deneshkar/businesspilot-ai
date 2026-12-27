
import type { Response } from 'express'
import type { BusinessRequest } from '../../middleware/business.middleware'

import {
  createApprovalRequest,
  getApprovalRequests,
  approveAndExecuteRequest,
  rejectApprovalRequest,
} from './approvals.service'

import { createApprovalSchema } from './approvals.validation'

export const createApproval = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const validation = createApprovalSchema.safeParse(req.body)

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid approval request',
        errors: validation.error.flatten(),
      })
    }

    const approval = await createApprovalRequest(
      req.businessId!,
      req.userId!,
      {
        ...validation.data,
        payload: validation.data.payload as Record<string, unknown>,
      }
    )

    return res.status(201).json({
      success: true,
      message: 'Approval request created successfully',
      data: approval,
    })
  } catch (error) {
    console.error('Create approval error:', error)

    return res.status(400).json({
      success: false,
      message: error instanceof Error
        ? error.message
        : 'Unable to create approval request',
    })
  }
}

export const listApprovals = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const approvals = await getApprovalRequests(req.businessId!)

    return res.status(200).json({
      success: true,
      count: approvals.length,
      data: approvals,
    })
  } catch (error) {
    console.error('List approvals error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve approval requests',
    })
  }
}

export const approveApproval = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const approval = await approveAndExecuteRequest(
      req.businessId!,
      String(req.params.id),
      req.userId!
    )

    return res.status(200).json({
      success: true,
      message: 'Approval processed and operation executed successfully',
      data: approval,
    })
  } catch (error) {
    console.error('Approve approval error:', error)

    return res.status(400).json({
      success: false,
      message: error instanceof Error
        ? error.message
        : 'Unable to approve request',
    })
  }
}

export const rejectApproval = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const approval = await rejectApprovalRequest(
      req.businessId!,
      String(req.params.id),
      req.userId!
    )

    return res.status(200).json({
      success: true,
      message: 'Approval request rejected successfully',
      data: approval,
    })
  } catch (error) {
    console.error('Reject approval error:', error)

    return res.status(400).json({
      success: false,
      message: error instanceof Error
        ? error.message
        : 'Unable to reject request',
    })
  }
}
