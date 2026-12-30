import { z } from 'zod'

export const createAgentTaskSchema = z
  .object({
    request: z.string().trim().min(1).max(4000),
    execute: z.boolean().optional(),
  })
  .strict()

export const businessMemorySchema = z
  .object({
    key: z.string().trim().min(1).max(100),
    value: z.string().trim().min(1).max(1000),
    category: z
      .enum(['preference', 'instruction', 'workflow'])
      .optional(),
    confirmed: z.boolean().optional(),
    retentionDays: z.number().int().min(1).max(3650).optional(),
  })
  .strict()
