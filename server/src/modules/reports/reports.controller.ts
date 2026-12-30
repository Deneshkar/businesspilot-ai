import type { Response } from 'express'
import type { BusinessRequest } from '../../middleware/business.middleware'

import {
  getDashboardSummary,
  getAnalyticsReport,
  getFinancialReconciliation,
  getInventoryValuation,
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

export const financialReconciliation = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const fromRaw = req.query.from
    const toRaw = req.query.to

    const parseDate = (value: unknown): Date | undefined => {
      if (typeof value !== 'string' || !value) return undefined
      const date = new Date(value)
      return Number.isNaN(date.getTime()) ? undefined : date
    }

    const from = parseDate(fromRaw)
    const to = parseDate(toRaw)

    if (fromRaw && !from) {
      return res.status(400).json({
        success: false,
        message: 'Invalid from date',
      })
    }

    if (toRaw && !to) {
      return res.status(400).json({
        success: false,
        message: 'Invalid to date',
      })
    }

    if (from && to && from > to) {
      return res.status(400).json({
        success: false,
        message: 'from date must be before to date',
      })
    }

    const report = await getFinancialReconciliation(req.businessId!, {
      from,
      to,
    })

    return res.status(200).json({
      success: true,
      message: 'Financial reconciliation retrieved successfully',
      data: report,
    })
  } catch (error) {
    console.error('Financial reconciliation error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve financial reconciliation',
    })
  }
}

export const inventoryValuation = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const report = await getInventoryValuation(req.businessId!)

    return res.status(200).json({
      success: true,
      message: 'Inventory valuation retrieved successfully',
      data: report,
    })
  } catch (error) {
    console.error('Inventory valuation error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve inventory valuation',
    })
  }
}