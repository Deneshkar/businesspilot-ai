
import { z } from 'zod'

export const aiMessageSchema = z.object({
  message: z.string().trim().min(1).max(4000),
})

export type AIMessageInput = z.infer<typeof aiMessageSchema>
