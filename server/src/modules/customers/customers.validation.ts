
import { z } from 'zod'

export const createCustomerSchema = z.object({
  name: z.string().trim().min(2).max(150),
  email: z.string().trim().email().toLowerCase().optional(),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(300).optional(),
  notes: z.string().trim().max(1000).optional(),
})

export const updateCustomerSchema = createCustomerSchema.partial()

export type CreateCustomerInput = z.infer<
  typeof createCustomerSchema
>

export type UpdateCustomerInput = z.infer<
  typeof updateCustomerSchema
>
