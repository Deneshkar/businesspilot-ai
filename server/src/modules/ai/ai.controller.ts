
import type { Response } from 'express'
import { ZodError } from 'zod'

import type { BusinessRequest } from '../../middleware/business.middleware'
import { aiMessageSchema } from './ai.validation'
import { generateAIResponse } from './ai.service'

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

    console.error('AI controller error:', error)

    return res.status(502).json({
      success: false,
      message: 'AI service is temporarily unavailable',
    })
  }
}
