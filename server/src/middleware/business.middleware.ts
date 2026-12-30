import type { Response, NextFunction } from 'express'
import type { AuthRequest } from './auth.middleware'
import Membership from '../models/Membership'
import {
  ROLES,
  type Permission,
  type Role,
} from '../config/permissions'
import { resolvePermissions } from '../utils/permissions'

export interface BusinessRequest extends AuthRequest {
  businessId?: string
  membershipId?: string
  businessRole?: Role
  businessPermissions?: Permission[]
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

    const role = membership.role as Role

    if (!(ROLES as readonly string[]).includes(role)) {
      return res.status(403).json({
        success: false,
        message: 'Unsupported business membership role',
      })
    }

    req.businessId = membership.businessId.toString()
    req.membershipId = membership._id.toString()
    req.businessRole = role
    req.businessPermissions = resolvePermissions(
      role,
      membership.permissionOverrides
    )

    next()
  } catch (error) {
    console.error('Business authorization error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to verify business access',
    })
  }
}
