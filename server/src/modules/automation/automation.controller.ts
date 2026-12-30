import type { Response } from 'express'
import type { BusinessRequest } from '../../middleware/business.middleware'

import {
  getAutomationEvents,
  emitDailySalesSummary,
  emitPendingPaymentReminder,
  findPendingPayments,
  verifyWebhookSignature,
} from './automation.service'

export const listEvents = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const events = await getAutomationEvents(req.businessId!)

    return res.status(200).json({
      success: true,
      count: events.length,
      data: events,
    })
  } catch (error) {
    console.error('List automation events error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve automation events',
    })
  }
}

export const triggerDailySummary = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const event = await emitDailySalesSummary(req.businessId!)

    return res.status(200).json({
      success: true,
      message: 'Daily sales summary generated',
      data: event,
    })
  } catch (error) {
    console.error('Trigger daily summary error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to generate daily sales summary',
    })
  }
}

export const triggerPendingPayments = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const event = await emitPendingPaymentReminder(req.businessId!)

    return res.status(200).json({
      success: true,
      message: 'Pending payment reminder generated',
      data: event,
    })
  } catch (error) {
    console.error('Trigger pending payments error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to generate pending payment reminder',
    })
  }
}

export const pendingPayments = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const pending = await findPendingPayments(req.businessId!)

    return res.status(200).json({
      success: true,
      count: pending.length,
      data: pending,
    })
  } catch (error) {
    console.error('Pending payments error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve pending payments',
    })
  }
}

export const receiveWebhook = (
  req: BusinessRequest,
  res: Response
) => {
  const signature = req.headers['x-shalora-signature']

  const rawBodyBuf = (req as unknown as { rawBody?: Buffer }).rawBody
  const rawBody = rawBodyBuf
    ? rawBodyBuf.toString('utf8')
    : typeof req.body === 'string'
      ? req.body
      : JSON.stringify(req.body)

  if (
    !verifyWebhookSignature(
      rawBody,
      typeof signature === 'string' ? signature : undefined
    )
  ) {
    return res.status(401).json({
      success: false,
      message: 'Invalid webhook signature',
    })
  }

  // Inbound webhooks are untrusted: businessId must come from a verified
  // signed payload and never be trusted from unauthenticated user input.
  const payload = req.body as Record<string, unknown>

  return res.status(200).json({
    success: true,
    message: 'Webhook received',
    data: { type: payload.type ?? null },
  })
}