
import type { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import { verifyAccessToken } from '../utils/token'

export interface AuthRequest extends Request {
  userId?: string
}

export const authenticate = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authorization = req.headers.authorization

  if (!authorization?.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required',
    })
  }

  const token = authorization.split(' ')[1]

  try {
    const payload = verifyAccessToken(token)

    if (
      typeof payload === 'string' ||
      payload.type !== 'access' ||
      typeof payload.sub !== 'string'
    ) {
      return res.status(401).json({
        success: false,
        message: 'Invalid access token',
      })
    }

    req.userId = payload.sub
    next()
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      return res.status(401).json({
        success: false,
        message: 'Access token expired',
      })
    }

    return res.status(401).json({
      success: false,
      message: 'Invalid access token',
    })
  }
}
