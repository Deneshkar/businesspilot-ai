import { ZodError } from 'zod'
import groq from '../../../config/groq'

import { PERMISSIONS } from '../../../config/permissions'
import { businessTools, validateToolArguments } from '../tools'
import {
  getToolMetadata,
  type ActionRisk,
  type AgentCapability,
  type ToolExecutionPolicy,
  type ToolKind,
} from '../tools/toolRegistry'
import type { AgentExecutionContext } from '../agent/agent.types'
import { taskPlanSchema } from './planning.schema'
import type {
  PlanStepInput,
  PlanValidationIssue,
  PlanValidationResult,
  PlanGenerationResult,
  ResolvedPlanStep,
  TaskPlanInput,
} from './planning.types'

const MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-20b'

export class PlanValidationError extends Error {
  readonly issues: PlanValidationIssue[]

  constructor(issues: PlanValidationIssue[]) {
    super(
      issues.length > 0
        ? `Plan validation failed: ${issues[0].message}`
        : 'Plan validation failed'
    )
    this.name = 'PlanValidationError'
    this.issues = issues
  }
}

const formatZodError = (error: unknown): string => {
  if (error instanceof ZodError) {
    return error.issues
      .map((issue) => {
        const path = issue.path.length > 0 ? `${issue.path.join('.')}: ` : ''
        return `${path}${issue.message}`
      })
      .join('; ')
  }

  return error instanceof Error ? error.message : 'Invalid arguments'
}

const detectCycles = (
  byId: Map<string, PlanStepInput>
): string[][] => {
  const cycles: string[][] = []
  const visiting = new Set<string>()
  const visited = new Set<string>()
  const stack: string[] = []

  const visit = (stepId: string) => {
    if (visited.has(stepId)) {
      return
    }

    if (visiting.has(stepId)) {
      const start = stack.indexOf(stepId)
      cycles.push([...stack.slice(start >= 0 ? start : 0), stepId])
      return
    }

    visiting.add(stepId)
    stack.push(stepId)

    const step = byId.get(stepId)

    for (const dependency of step?.dependsOn ?? []) {
      if (byId.has(dependency)) {
        visit(dependency)
      }
    }

    stack.pop()
    visiting.delete(stepId)
    visited.add(stepId)
  }

  for (const stepId of byId.keys()) {
    visit(stepId)
  }

  return cycles
}

export const validatePlan = (
  plan: TaskPlanInput,
  context: AgentExecutionContext
): PlanValidationResult => {
  const issues: PlanValidationIssue[] = []
  const resolvedSteps: ResolvedPlanStep[] = []
  const byId = new Map<string, PlanStepInput>()
  const permissionSet = new Set(context.permissions)

  if (plan.steps.length === 0) {
    issues.push({
      code: 'EMPTY_PLAN',
      message: 'The plan must contain at least one step.',
    })
  }

  if (plan.steps.length > context.limits.maxSteps) {
    issues.push({
      code: 'STEP_LIMIT_EXCEEDED',
      message: `The plan has ${plan.steps.length} steps but the limit is ${context.limits.maxSteps}.`,
    })
  }

  for (const step of plan.steps) {
    if (byId.has(step.stepId)) {
      issues.push({
        stepId: step.stepId,
        code: 'DUPLICATE_STEP_ID',
        message: `Step ID "${step.stepId}" is used more than once.`,
      })
    } else {
      byId.set(step.stepId, step)
    }
  }

  for (const step of plan.steps) {
    let capability: AgentCapability | null = null
    let kind: ResolvedPlanStep['kind'] = 'analysis'
    let risk: ActionRisk = 'low'
    let policy: ToolExecutionPolicy | null = null
    let requiresApproval = false

    if (!step.toolName) {
      issues.push({
        stepId: step.stepId,
        code: 'MISSING_TOOL',
        message: `Step "${step.stepId}" must reference a registered business tool.`,
      })
    } else {
      const metadata = getToolMetadata(step.toolName)

      if (!metadata) {
        issues.push({
          stepId: step.stepId,
          code: 'UNKNOWN_TOOL',
          message: `Tool "${step.toolName}" is not registered.`,
        })
      } else {
        capability = metadata.capability
        kind = metadata.kind as ToolKind
        risk = metadata.risk
        policy = metadata.policy
        requiresApproval = metadata.policy === 'prepare_approval'

        if (!permissionSet.has(metadata.requiredPermission)) {
          issues.push({
            stepId: step.stepId,
            code: 'UNAUTHORIZED_TOOL',
            message: `Step "${step.stepId}" requires the "${metadata.requiredPermission}" permission, which the current employee does not have.`,
          })
        }

        // Arguments that contain template placeholders (or fan-out steps)
        // can only be validated after runtime resolution. executeBusinessTool
        // still validates the resolved arguments with Zod before execution.
        const hasTemplates =
          step.forEach !== null && step.forEach !== undefined
            ? true
            : JSON.stringify(step.arguments ?? {}).includes('{{')

        if (!hasTemplates) {
          try {
            validateToolArguments(step.toolName, step.arguments)
          } catch (error) {
            issues.push({
              stepId: step.stepId,
              code: 'INVALID_ARGUMENTS',
              message: `Step "${step.stepId}" has invalid arguments: ${formatZodError(error)}`,
            })
          }
        }
      }
    }

    for (const dependency of step.dependsOn) {
      if (dependency === step.stepId) {
        issues.push({
          stepId: step.stepId,
          code: 'SELF_DEPENDENCY',
          message: `Step "${step.stepId}" cannot depend on itself.`,
        })
      } else if (!byId.has(dependency)) {
        issues.push({
          stepId: step.stepId,
          code: 'UNKNOWN_DEPENDENCY',
          message: `Step "${step.stepId}" depends on unknown step "${dependency}".`,
        })
      }
    }

    if (step.forEach) {
      const rootStepId = step.forEach.from.split('.')[0]

      if (!byId.has(rootStepId)) {
        issues.push({
          stepId: step.stepId,
          code: 'UNKNOWN_FOREACH_SOURCE',
          message: `Step "${step.stepId}" iterates over unknown step "${rootStepId}".`,
        })
      } else if (!step.dependsOn.includes(rootStepId)) {
        issues.push({
          stepId: step.stepId,
          code: 'MISSING_FOREACH_DEPENDENCY',
          message: `Step "${step.stepId}" iterates over "${rootStepId}" but does not declare it as a dependency.`,
        })
      }
    }

    resolvedSteps.push({
      ...step,
      capability,
      kind,
      risk,
      policy,
      requiresApproval,
    })
  }

  for (const cycle of detectCycles(byId)) {
    issues.push({
      code: 'DEPENDENCY_CYCLE',
      message: `Circular dependency detected: ${cycle.join(' -> ')}.`,
    })
  }

  return {
    valid: issues.length === 0,
    issues,
    steps: resolvedSteps,
  }
}

const extractLimit = (
  request: string,
  fallback: number,
  max: number
): number => {
  const match = request.match(/(\d+)/)
  const value = match ? Number(match[1]) : Number.NaN

  if (!Number.isFinite(value) || value < 1) {
    return fallback
  }

  return Math.min(value, max)
}

export const buildDeterministicPlan = (
  request: string,
  context: AgentExecutionContext
): TaskPlanInput | null => {
  const normalized = request.toLowerCase()

  if (
    /(low[\s-]*stock|running low|reorder|replenish|restock|minimum stock)/i.test(
      normalized
    )
  ) {
    const explicitlyReadOnly =
      /\b(read[\s-]?only|plain text only|without modifying|do not modify|don't modify|must not modify|no business data changes|use read[\s-]?only tools)\b/i.test(
        normalized
      )

    const explicitlyForbidsAdjustments =
      /\b(?:do not|don't|must not|never|without)\b.{0,30}\b(?:create|prepare|make|submit|generate)\b.{0,30}\b(?:stock\s+)?(?:adjustment|replenishment|reorder)\b/i.test(
        normalized
      )

    const wantsAdjustment =
      !explicitlyReadOnly &&
      !explicitlyForbidsAdjustments &&
      /\b(adjust|replenish|reorder|restock|prepare|proposal|request)\b/i.test(
        normalized
      )
    const canAdjust = context.permissions.includes(
      PERMISSIONS.INVENTORY_ADJUST_STOCK
    )

    const steps: PlanStepInput[] = [
      {
        stepId: 'low_stock',
        title: 'Retrieve low-stock products',
        toolName: 'get_low_stock_products',
        arguments: {},
        dependsOn: [],
      },
    ]

    if (wantsAdjustment && canAdjust) {
      steps.push({
        stepId: 'prepare_adjustments',
        title: 'Prepare stock adjustment requests',
        toolName: 'request_stock_adjustment',
        arguments: {
          productName: '{{item.name}}',
          adjustment: '{{item.suggestedRestock}}',
        },
        forEach: { from: 'low_stock.products', as: 'item' },
        dependsOn: ['low_stock'],
      })
    }

    return {
      goal:
        wantsAdjustment && canAdjust
          ? 'Identify low-stock products and prepare stock adjustment requests for approval'
          : 'Identify low-stock products',
      steps,
    }
  }

  if (/(sales|revenue|income|profit)/i.test(normalized)) {
    return {
      goal: 'Retrieve the business sales and revenue summary',
      steps: [
        {
          stepId: 'sales_summary',
          title: 'Retrieve sales summary',
          toolName: 'get_sales_summary',
          arguments: {},
          dependsOn: [],
        },
      ],
    }
  }

  if (/order/i.test(normalized)) {
    return {
      goal: 'Retrieve recent orders',
      steps: [
        {
          stepId: 'recent_orders',
          title: 'Retrieve recent orders',
          toolName: 'get_recent_orders',
          arguments: { limit: extractLimit(normalized, 10, 20) },
          dependsOn: [],
        },
      ],
    }
  }

  if (/customer/i.test(normalized)) {
    const quoted = request.match(/["']([^"']{1,100})["']/)
    const named = request.match(
      /(?:named|called|for)\s+([A-Za-z0-9 .@_-]{1,100})/i
    )
    const search = quoted?.[1]?.trim() ?? named?.[1]?.trim()

    if (!search) {
      return null
    }

    return {
      goal: `Search customer records for "${search}"`,
      steps: [
        {
          stepId: 'search_customers',
          title: 'Search customer records',
          toolName: 'search_customers',
          arguments: { search },
          dependsOn: [],
        },
      ],
    }
  }

  if (/(inventory|products|stock)/i.test(normalized)) {
    return {
      goal: 'Retrieve inventory products',
      steps: [
        {
          stepId: 'inventory',
          title: 'Retrieve inventory products',
          toolName: 'get_inventory_products',
          arguments: { limit: extractLimit(normalized, 50, 100) },
          dependsOn: [],
        },
      ],
    }
  }

  return null
}

const PLANNER_SYSTEM_PROMPT = `You are the planning engine for Shalora AI.
Return ONLY a valid JSON object with the shape:
{"goal": string, "steps": [{"stepId": string, "title": string, "toolName": string, "arguments": object, "forEach": null | {"from": "stepId.path", "as": "item"}, "dependsOn": string[]}]}

Rules:
- Only use tools from the provided availableTools list. Never invent tool names.
- Every step must reference a registered tool.
- dependsOn may only reference stepIds defined in this plan. No circular dependencies.
- Arguments must match the tool's JSON schema exactly.
- To repeat a tool over a list returned by an earlier step, use forEach.from = "stepId.arrayPath" and reference item fields in arguments as "{{item.field}}".
- Never output code, scripts, or explanations. Only JSON.
- Respect the user's request and the business context. If information is unavailable in the tool set, plan only what the tools can actually provide.`

const generatePlanWithModel = async (input: {
  request: string
  context: AgentExecutionContext
  memoryContext: string[]
}): Promise<TaskPlanInput> => {
  const toolCatalog = businessTools.map((tool) => ({
    name: tool.function.name,
    description: tool.function.description,
    parameters: tool.function.parameters,
  }))

  const completion = await groq.chat.completions.create({
    model: MODEL,
    messages: [
      { role: 'system', content: PLANNER_SYSTEM_PROMPT },
      {
        role: 'user',
        content: JSON.stringify({
          request: input.request,
          businessContext: input.memoryContext,
          availableTools: toolCatalog,
        }),
      },
    ],
    response_format: { type: 'json_object' },
    max_completion_tokens: 1024,
  })

  const content = completion.choices[0]?.message?.content

  if (!content) {
    throw new Error('Planning model returned an empty response')
  }

  let parsedJson: unknown

  try {
    parsedJson = JSON.parse(content)
  } catch {
    throw new PlanValidationError([
      {
        code: 'INVALID_PLAN_JSON',
        message: 'The planning model did not return valid JSON.',
      },
    ])
  }

  let parsed

  try {
    parsed = taskPlanSchema.parse(parsedJson)
  } catch (error) {
    throw new PlanValidationError([
      {
        code: 'INVALID_PLAN_SCHEMA',
        message: `The generated plan has an invalid shape: ${formatZodError(error)}`,
      },
    ])
  }

  return {
    goal: parsed.goal,
    steps: parsed.steps.map((step) => ({
      stepId: step.stepId,
      title: step.title,
      description: step.description,
      toolName: step.toolName,
      arguments: step.arguments ?? {},
      forEach: step.forEach ?? null,
      dependsOn: step.dependsOn ?? [],
    })),
  }
}

export const buildPlanForRequest = async (input: {
  request: string
  context: AgentExecutionContext
  memoryContext: string[]
}): Promise<PlanGenerationResult> => {
  const deterministic = buildDeterministicPlan(input.request, input.context)

  if (deterministic) {
    const validation = validatePlan(deterministic, input.context)
    return { plan: deterministic, validation, source: 'rules' }
  }

  const modelPlan = await generatePlanWithModel(input)
  const validation = validatePlan(modelPlan, input.context)

  if (!validation.valid) {
    throw new PlanValidationError(validation.issues)
  }

  return { plan: modelPlan, validation, source: 'model' }
}
