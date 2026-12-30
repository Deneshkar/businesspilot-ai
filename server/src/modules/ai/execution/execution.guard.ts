import type { AgentExecutionLimits } from '../agent/agent.types'

export class ExecutionGuardError extends Error {
  readonly code: string

  constructor(code: string, message: string) {
    super(message)
    this.name = 'ExecutionGuardError'
    this.code = code
  }
}

const stableStringify = (value: unknown): string => {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`
  }

  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
      .join(',')}}`
  }

  return JSON.stringify(value ?? null)
}

export const MAX_REPEATED_TOOL_SIGNATURE = 3

export class ExecutionGuard {
  private readonly startedAt = Date.now()
  private toolCalls = 0
  private retriesUsed = 0
  private readonly executedSteps = new Set<string>()
  private readonly signatureCounts = new Map<string, number>()

  constructor(private readonly limits: AgentExecutionLimits) {}

  assertStepNotExecuted(stepId: string): void {
    if (this.executedSteps.has(stepId)) {
      throw new ExecutionGuardError(
        'REPEATED_STEP',
        `Step "${stepId}" was already executed in this task.`
      )
    }
  }

  assertWithinDuration(): void {
    if (Date.now() - this.startedAt > this.limits.maxDurationMs) {
      throw new ExecutionGuardError(
        'DURATION_LIMIT_EXCEEDED',
        `Execution exceeded the maximum duration of ${this.limits.maxDurationMs}ms.`
      )
    }
  }

  markStepStarted(stepId: string): void {
    this.assertStepNotExecuted(stepId)
    this.executedSteps.add(stepId)
  }

  countToolCall(toolName: string): void {
    this.toolCalls += 1

    if (this.toolCalls > this.limits.maxToolCalls) {
      throw new ExecutionGuardError(
        'TOOL_CALL_LIMIT_EXCEEDED',
        `Execution exceeded the maximum of ${this.limits.maxToolCalls} tool calls while invoking "${toolName}".`
      )
    }
  }

  recordToolInvocation(
    toolName: string,
    args: unknown
  ): void {
    const signature = `${toolName}:${stableStringify(args)}`
    const count = (this.signatureCounts.get(signature) ?? 0) + 1
    this.signatureCounts.set(signature, count)

    if (count > MAX_REPEATED_TOOL_SIGNATURE) {
      throw new ExecutionGuardError(
        'REPEATED_TOOL_CALL',
        `Detected a repeated tool call for "${toolName}" with identical arguments.`
      )
    }
  }

  canRetry(): boolean {
    return this.retriesUsed < this.limits.maxRetries
  }

  consumeRetry(): void {
    this.retriesUsed += 1
  }
}
