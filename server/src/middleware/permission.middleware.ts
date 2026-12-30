import type { Response, NextFunction } from 'express'
import type { BusinessRequest } from './business.middleware'
import type { Permission, Role } from '../config/permissions'

export const requirePermission = (permission: Permission) => (
  req: BusinessRequest,
  res: Response,
  next: NextFunction
) => {
  if (!req.businessPermissions) {
    return res.status(403).json({
      success: false,
      message: 'Business access verification required',
    })
  }

  if (!req.businessPermissions.includes(permission)) {
    return res.status(403).json({
      success: false,
      message: 'You do not have permission to perform this action',
    })
  }

  next()
}

export const requireRole = (...roles: Role[]) => (
  req: BusinessRequest,
  res: Response,
  next: NextFunction
) => {
  if (!req.businessRole || !roles.includes(req.businessRole)) {
    return res.status(403).json({
      success: false,
      message: 'Your role cannot perform this action',
    })
  }

  next()
}
