
import { z } from 'zod'

export const createApprovalSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('inventory_stock_adjustment'),
    title: z.string().trim().min(3).max(150),
    description: z.string().trim().min(3).max(1000),
    risk: z.enum(['low', 'medium', 'high']),
    payload: z.object({
      productId: z.string().regex(/^[0-9a-fA-F]{24}$/),
      adjustment: z.number().int().refine((value) => value !== 0),
    }).strict(),
  }).strict(),

  z.object({
    type: z.literal('order_status_change'),
    title: z.string().trim().min(3).max(150),
    description: z.string().trim().min(3).max(1000),
    risk: z.enum(['low', 'medium', 'high']),
    payload: z.object({
      orderId: z.string().regex(/^[0-9a-fA-F]{24}$/),
      expectedStatus: z.enum(['pending', 'confirmed']),
      targetStatus: z.enum(['confirmed', 'completed']),
    }).strict(),
  }).strict(),
])
