import type {
  AgentCapability,
  ActionRisk,
  ToolExecutionPolicy,
  ToolKind,
} from '../tools/toolRegistry'

export interface PlanStepForEach {
  from: string
  as: string
}

export interface PlanStepInput {
  stepId: string
  title: string
  description?: string
  toolName: string | null
  arguments: Record<string, unknown>
  forEach?: PlanStepForEach | null
  dependsOn: string[]
}

export interface TaskPlanInput {
  goal: string
  steps: PlanStepInput[]
}

export interface ResolvedPlanStep extends PlanStepInput {
  capability: AgentCapability | null
  kind: ToolKind | 'analysis'
  risk: ActionRisk
  policy: ToolExecutionPolicy | null
  requiresApproval: boolean
}

export interface PlanValidationIssue {
  stepId?: string
  code: string
  message: string
}

export interface PlanValidationResult {
  valid: boolean
  issues: PlanValidationIssue[]
  steps: ResolvedPlanStep[]
}

export interface PlanGenerationResult {
  plan: TaskPlanInput
  validation: PlanValidationResult
  source: 'rules' | 'model'
}
