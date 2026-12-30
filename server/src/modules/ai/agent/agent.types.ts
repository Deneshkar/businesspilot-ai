import type { Permission, Role } from '../../../config/permissions'

export interface AgentExecutionLimits {
  maxSteps: number
  maxToolCalls: number
  maxDurationMs: number
  maxRetries: number
}

export interface AgentExecutionContext {
  businessId: string
  userId: string
  membershipId: string
  role: Role
  permissions: Permission[]
  limits: AgentExecutionLimits
}

const readPositiveInt = (
  name: string,
  fallback: number
): number => {
  const raw = process.env[name]

  if (!raw) {
    return fallback
  }

  const value = Number(raw)

  if (!Number.isFinite(value) || value <= 0) {
    return fallback
  }

  return Math.floor(value)
}

export const getExecutionLimits = (
  overrides?: Partial<AgentExecutionLimits>
): AgentExecutionLimits => ({
  maxSteps: overrides?.maxSteps ?? readPositiveInt('AGENT_MAX_STEPS', 10),
  maxToolCalls:
    overrides?.maxToolCalls ??
    readPositiveInt('AGENT_MAX_TOOL_CALLS', 10),
  maxDurationMs:
    overrides?.maxDurationMs ??
    readPositiveInt('AGENT_MAX_DURATION_MS', 30000),
  maxRetries:
    overrides?.maxRetries ??
    readPositiveInt('AGENT_MAX_RETRIES', 1),
})

export interface AgentPlanStepResponse {
  stepId: string
  title: string
  toolName: string | null
  capability: string | null
  kind: string
  risk: string
  policy: string | null
  dependsOn: string[]
  status: string
  result?: unknown
  error?: string | null
  approvalId?: string | null
  durationMs?: number | null
}

export interface AgentTaskResponse {
  taskId: string
  request: string
  goal: string | null
  status: string
  summary: string | null
  plan: AgentPlanStepResponse[]
  approvals: Array<{
    approvalId: string
    stepId: string | null
    status: string
    title?: string
  }>
  errors: string[]
  error: string | null
  createdAt?: Date
  completedAt?: Date | null
}
