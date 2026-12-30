
import type { Response } from 'express'
import { ZodError } from 'zod'

import type { BusinessRequest } from '../../middleware/business.middleware'
import { AppError } from '../../utils/errors'
import { aiMessageSchema } from './ai.validation'
import { generateAIResponse } from './ai.service'
import { getRecentAIActivities } from './aiActivity.service'

export const chat = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const input = aiMessageSchema.parse(req.body)

    const response = await generateAIResponse(
  input.message,
  req.businessId!,
  req.userId!
)

    return res.status(200).json({
      success: true,
      data: {
        response,
      },
    })
  } catch (error) {
    if (error instanceof ZodError) {
      return res.status(400).json({
        success: false,
        message: 'Invalid message',
        errors: error.issues,
      })
    }

    if (error instanceof AppError) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      })
    }

    console.error('AI controller error:', error)

    return res.status(502).json({
      success: false,
      message: 'AI service is temporarily unavailable',
    })
  }
}

export const getActivities = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const requestedLimit = Number(req.query.limit ?? 10)

    if (
      !Number.isInteger(requestedLimit) ||
      requestedLimit < 1 ||
      requestedLimit > 20
    ) {
      return res.status(400).json({
        success: false,
        message: 'Limit must be between 1 and 20',
      })
    }

    const activities = await getRecentAIActivities(
      req.businessId!,
      requestedLimit
    )

    return res.status(200).json({
      success: true,
      count: activities.length,
      data: activities,
    })
  } catch (error) {
    console.error('Get AI activities error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve AI activities',
    })
  }
}
