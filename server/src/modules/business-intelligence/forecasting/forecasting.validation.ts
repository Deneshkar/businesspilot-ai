import { z } from 'zod'

const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, 'Invalid MongoDB ID')

export const forecastGranularitySchema = z.enum(['day', 'month'])

export const productForecastQuerySchema = z
  .object({
    productId: objectIdSchema.optional(),
    horizon: z.coerce.number().int().min(1).max(90).optional(),
    granularity: forecastGranularitySchema.optional(),
    limit: z.coerce.number().int().min(1).max(20).optional(),
    store: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
  })
  .strict()

export const monthlyForecastQuerySchema = z
  .object({
    months: z.coerce.number().int().min(1).max(12).optional(),
    store: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
  })
  .strict()

export const forecastHistoryQuerySchema = z
  .object({
    scope: z.enum(['product_demand', 'monthly_sales']).optional(),
    productId: objectIdSchema.optional(),
    limit: z.coerce.number().int().min(1).max(50).optional(),
  })
  .strict()

export const generateForecastSchema = z
  .object({
    scope: z.enum(['product_demand', 'monthly_sales', 'all']).default('all'),
    productId: objectIdSchema.optional(),
    horizon: z.coerce.number().int().min(1).max(90).optional(),
    granularity: forecastGranularitySchema.optional(),
    months: z.coerce.number().int().min(1).max(12).optional(),
    limit: z.coerce.number().int().min(1).max(20).optional(),
  })
  .strict()

export type ProductForecastQuery = z.infer<
  typeof productForecastQuerySchema
>
export type MonthlyForecastQuery = z.infer<
  typeof monthlyForecastQuerySchema
>
export type ForecastHistoryQuery = z.infer<
  typeof forecastHistoryQuerySchema
>
export type GenerateForecastInput = z.infer<
  typeof generateForecastSchema
>
