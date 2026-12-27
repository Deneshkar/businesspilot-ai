
import type { Response } from 'express'
import type { BusinessRequest } from '../../middleware/business.middleware'

import {
  getDashboardSummary,
  getAnalyticsReport,
} from './reports.service'

export const dashboardSummary = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const report = await getDashboardSummary(req.businessId!)

    return res.status(200).json({
      success: true,
      message: 'Dashboard report retrieved successfully',
      data: report,
    })
  } catch (error) {
    console.error('Dashboard report error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve dashboard report',
    })
  }
}

// ANALYTICS REPORT CONTROLLER

export const analyticsReport = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const period = req.query.period

    if (period !== '6-months' && period !== '12-months') {
      return res.status(400).json({
        success: false,
        message: 'Period must be 6-months or 12-months',
      })
    }

    const report = await getAnalyticsReport(
      req.businessId!,
      period
    )

    return res.status(200).json({
      success: true,
      message: 'Analytics report retrieved successfully',
      data: report,
    })
  } catch (error) {
    console.error('Analytics report error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve analytics report',
    })
  }
}
