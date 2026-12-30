import type { Response } from 'express'
import { ZodError } from 'zod'

import type { BusinessRequest } from '../../middleware/business.middleware'
import { AppError } from '../../utils/errors'
import {
  createEmployeeSchema,
  updateEmployeePermissionsSchema,
  updateEmployeeSchema,
  updateEmployeeStatusSchema,
} from './employees.validation'
import * as employeeService from './employees.service'

const handleError = (
  error: unknown,
  res: Response,
  fallbackMessage: string,
  validationMessage: string
) => {
  if (error instanceof ZodError) {
    return res.status(400).json({
      success: false,
      message: validationMessage,
      errors: error.issues,
    })
  }

  if (error instanceof AppError) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
    })
  }

  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 11000
  ) {
    return res.status(409).json({
      success: false,
      message: 'An account with this email already exists',
    })
  }

  console.error(fallbackMessage, error)

  return res.status(500).json({
    success: false,
    message: fallbackMessage,
  })
}

export const list = async (req: BusinessRequest, res: Response) => {
  try {
    const employees = await employeeService.getEmployees(
      req.businessId!,
      req.userId!
    )

    return res.status(200).json({
      success: true,
      count: employees.length,
      data: employees,
    })
  } catch (error) {
    return handleError(
      error,
      res,
      'Unable to retrieve employees',
      'Invalid employee information'
    )
  }
}

export const create = async (req: BusinessRequest, res: Response) => {
  try {
    const input = createEmployeeSchema.parse(req.body)

    const employee = await employeeService.createEmployee(
      req.businessId!,
      req.userId!,
      input
    )

    return res.status(201).json({
      success: true,
      message:
        employee.status === 'invited'
          ? 'Employee invitation created successfully'
          : 'Employee created successfully',
      data: employee,
    })
  } catch (error) {
    return handleError(
      error,
      res,
      'Unable to create employee',
      'Invalid employee information'
    )
  }
}

export const update = async (req: BusinessRequest, res: Response) => {
  try {
    const input = updateEmployeeSchema.parse(req.body)

    const employee = await employeeService.updateEmployee(
      req.businessId!,
      req.userId!,
      String(req.params.id),
      input
    )

    return res.status(200).json({
      success: true,
      message: 'Employee updated successfully',
      data: employee,
    })
  } catch (error) {
    return handleError(
      error,
      res,
      'Unable to update employee',
      'Invalid employee information'
    )
  }
}

export const updateStatus = async (req: BusinessRequest, res: Response) => {
  try {
    const input = updateEmployeeStatusSchema.parse(req.body)

    const employee = await employeeService.updateEmployeeStatus(
      req.businessId!,
      req.userId!,
      String(req.params.id),
      input
    )

    return res.status(200).json({
      success: true,
      message:
        employee.status === 'active'
          ? 'Employee reactivated successfully'
          : 'Employee deactivated successfully',
      data: employee,
    })
  } catch (error) {
    return handleError(
      error,
      res,
      'Unable to update employee status',
      'Invalid employee status'
    )
  }
}

export const updatePermissions = async (
  req: BusinessRequest,
  res: Response
) => {
  try {
    const input = updateEmployeePermissionsSchema.parse(req.body)

    const employee = await employeeService.updateEmployeePermissions(
      req.businessId!,
      req.userId!,
      String(req.params.id),
      input
    )

    return res.status(200).json({
      success: true,
      message: 'Employee permissions updated successfully',
      data: employee,
    })
  } catch (error) {
    return handleError(
      error,
      res,
      'Unable to update employee permissions',
      'Invalid permission settings'
    )
  }
}
