import { z } from 'zod'

export const createOrderSchema = z.object({
  customerId: z.string().regex(/^[a-f\d]{24}$/i),
  items: z.array(
    z.object({
      productId: z.string().regex(/^[a-f\d]{24}$/i),
      quantity: z.number().int().positive(),
    })
  ).min(1),
  notes: z.string().max(1000).optional(),
})

export const updateOrderStatusSchema = z.object({
  status: z.enum([
    'pending',
    'confirmed',
    'completed',
    'cancelled',
  ]),
})

export const recordPaymentSchema = z.object({
  amount: z.number().positive(),
  method: z.enum(['cash', 'card', 'bank_transfer']),
  reference: z.string().trim().max(100).optional(),
})

export const duplicateItemCheckSchema = z.object({
  productId: z.string().regex(/^[a-f\d]{24}$/i),
  quantity: z.number().int().positive(),
})

export type CreateOrderInput = z.infer<typeof createOrderSchema>
export type DuplicateItemCheckInput = z.infer<typeof duplicateItemCheckSchema>