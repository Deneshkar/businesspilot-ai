import { z } from 'zod'

export const createProductSchema = z.object({
  name: z.string().trim().min(2).max(150),
  sku: z.string().trim().min(2).max(50),
  category: z.string().trim().min(2).max(100),
  brand: z.string().trim().max(100).optional(),
  purchasePrice: z.number().min(0),
  sellingPrice: z.number().min(0),
  quantity: z.number().int().min(0),
  lowStockThreshold: z.number().int().min(0).default(5),
  description: z.string().max(1000).optional(),
})

export const updateProductSchema = createProductSchema
  .partial()
  .omit({ lowStockThreshold: true })
  .extend({
    lowStockThreshold: z.number().int().min(0).optional(),
  })

export const updateStockSchema = z.object({
  quantity: z.number().int().min(0),
  reason: z.string().trim().min(1).max(200),
  recordedBy: z.string().regex(/^[a-f\d]{24}$/i).optional(),
})

export type CreateProductInput = z.infer<typeof createProductSchema>