
import type { Response } from 'express'
import mongoose from 'mongoose'
import { ZodError } from 'zod'

import type { BusinessRequest } from '../../middleware/business.middleware'

import {
  createCustomerSchema,
  updateCustomerSchema,
} from './customers.validation'

import * as customerService from './customers.service'

export const create = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const input = createCustomerSchema.parse(req.body)

    const customer = await customerService.createCustomer(
      req.businessId!,
      input
    )

    return res.status(201).json({
      success: true,
      message: 'Customer created successfully',
      data: customer,
    })
  } catch (error) {
    if (error instanceof ZodError) {
      return res.status(400).json({
        success: false,
        message: 'Invalid customer information',
        errors: error.issues,
      })
    }

    console.error('Create customer error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to create customer',
    })
  }
}

export const list = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const search =
      typeof req.query.search === 'string'
        ? req.query.search
        : undefined

    const customers = await customerService.getCustomers(
      req.businessId!,
      search
    )

    return res.status(200).json({
      success: true,
      count: customers.length,
      data: customers,
    })
  } catch (error) {
    console.error('Get customers error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve customers',
    })
  }
}

export const update = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const customerId = String(req.params.id)

    if (!mongoose.isValidObjectId(customerId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid customer ID',
      })
    }

    const input = updateCustomerSchema.parse(req.body)

    const customer = await customerService.updateCustomer(
      req.businessId!,
      customerId,
      input
    )

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found',
      })
    }

    return res.status(200).json({
      success: true,
      message: 'Customer updated successfully',
      data: customer,
    })
  } catch (error) {
    if (error instanceof ZodError) {
      return res.status(400).json({
        success: false,
        message: 'Invalid customer information',
        errors: error.issues,
      })
    }

    console.error('Update customer error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to update customer',
    })
  }
}

export const remove = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const customerId = String(req.params.id)

    if (!mongoose.isValidObjectId(customerId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid customer ID',
      })
    }

    const customer = await customerService.deleteCustomer(
      req.businessId!,
      customerId
    )

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found',
      })
    }

    return res.status(200).json({
      success: true,
      message: 'Customer archived successfully',
    })
  } catch (error) {
    console.error('Delete customer error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to archive customer',
    })
  }
}
