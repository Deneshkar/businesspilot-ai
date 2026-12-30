import { z } from 'zod'

export const planStepSchema = z
  .object({
    stepId: z
      .string()
      .trim()
      .min(1)
      .max(40)
      .regex(/^[A-Za-z0-9_-]+$/, 'stepId must be alphanumeric'),
    title: z.string().trim().min(1).max(150),
    description: z.string().trim().max(500).optional(),
    toolName: z.string().trim().min(1).max(80).nullable(),
    arguments: z.record(z.string(), z.unknown()).default({}),
    forEach: z
      .object({
        from: z.string().trim().min(1).max(120),
        as: z
          .string()
          .trim()
          .regex(/^[A-Za-z_][A-Za-z0-9_]*$/)
          .default('item'),
      })
      .strict()
      .nullable()
      .optional(),
    dependsOn: z
      .array(z.string().trim().min(1).max(40))
      .default([]),
  })
  .strict()

export const taskPlanSchema = z
  .object({
    goal: z.string().trim().min(1).max(500),
    steps: z.array(planStepSchema).min(1).max(100),
  })
  .strict()

export type TaskPlanParseInput = z.infer<typeof taskPlanSchema>
