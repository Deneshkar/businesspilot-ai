import { z } from 'zod'

import {
  PERMISSIONS,
  type Permission,
} from '../../config/permissions'

export const EMPLOYEE_ROLES = [
  'admin',
  'manager',
  'inventory_staff',
  'cashier',
] as const

export type EmployeeRole = (typeof EMPLOYEE_ROLES)[number]

const permissionValues = Object.values(PERMISSIONS) as [
  Permission,
  ...Permission[],
]

const employeeRoleSchema = z.enum(EMPLOYEE_ROLES)
const permissionSchema = z.enum(permissionValues)

export const createEmployeeSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(128).optional(),
  role: employeeRoleSchema,
  status: z.enum(['active', 'invited']).default('active'),
})

export const updateEmployeeSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    email: z.string().trim().email().toLowerCase().optional(),
    role: employeeRoleSchema.optional(),
  })
  .refine(
    (input) =>
      input.name !== undefined ||
      input.email !== undefined ||
      input.role !== undefined,
    {
      message: 'At least one field is required',
    }
  )

export const updateEmployeeStatusSchema = z.object({
  status: z.enum(['active', 'suspended']),
})

export const updateEmployeePermissionsSchema = z
  .object({
    granted: z.array(permissionSchema).default([]),
    revoked: z.array(permissionSchema).default([]),
  })
  .superRefine((value, context) => {
    const overlap = value.granted.find((permission) =>
      value.revoked.includes(permission)
    )

    if (overlap) {
      context.addIssue({
        code: 'custom',
        message: 'A permission cannot be both granted and revoked',
        path: ['granted'],
      })
    }
  })

export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>
export type UpdateEmployeeStatusInput = z.infer<
  typeof updateEmployeeStatusSchema
>
export type UpdateEmployeePermissionsInput = z.infer<
  typeof updateEmployeePermissionsSchema
>
