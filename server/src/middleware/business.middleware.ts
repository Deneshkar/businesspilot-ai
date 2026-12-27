
import type { Response, NextFunction } from 'express'
import type { AuthRequest } from './auth.middleware'
import Membership from '../models/Membership'

export interface BusinessRequest extends AuthRequest {
  businessId?: string
  businessRole?: string
}

export const requireBusinessAccess = async (
  req: BusinessRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      })
    }

    const membership = await Membership.findOne({
      userId: req.userId,
      status: 'active',
    })

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: 'No active business membership found',
      })
    }

    req.businessId = membership.businessId.toString()
    req.businessRole = membership.role

    next()
  } catch (error) {
    console.error('Business authorization error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to verify business access',
    })
  }
}
