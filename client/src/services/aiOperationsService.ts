import api from './api'

export type AgentTaskStatus =
  | 'pending'
  | 'planning'
  | 'awaiting_approval'
  | 'executing'
  | 'completed'
  | 'failed'
  | 'rejected'
  | 'cancelled'

export type PlanStepStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'
  | 'awaiting_approval'
  | 'skipped'

export interface AgentPlanStep {
  stepId: string
  title: string
  toolName: string | null
  capability: string | null
  kind: string
  risk: 'low' | 'medium' | 'high'
  policy: string | null
  dependsOn: string[]
  status: PlanStepStatus
  result?: unknown
  error?: string | null
  approvalId?: string | null
  durationMs?: number | null
}

export interface AgentTaskApproval {
  approvalId: string
  stepId: string | null
  status: string
  title?: string
}

export interface AgentTask {
  taskId: string
  request: string
  goal: string | null
  status: AgentTaskStatus
  summary: string | null
  plan: AgentPlanStep[]
  approvals: AgentTaskApproval[]
  errors: string[]
  error: string | null
  createdAt?: string
  completedAt?: string | null
}

export interface AgentTaskExecution {
  _id: string
  taskId: string
  stepId: string
  toolName: string
  arguments: Record<string, unknown>
  capability?: string | null
  kind: string
  risk: 'low' | 'medium' | 'high'
  status: 'success' | 'failed' | 'denied' | 'awaiting_approval' | 'skipped'
  result?: unknown
  error?: string | null
  durationMs?: number
  approvalId?: string | null
  createdAt: string
}

export interface AgentTaskSummary {
  taskId: string
  request: string
  goal: string | null
  status: AgentTaskStatus
  summary: string | null
  stepCount: number
  approvalCount: number
  createdAt: string
  completedAt: string | null
}

export interface AgentCapability {
  capability: string
  label: string
  tools: Array<{
    name: string
    kind: string
    risk: string
    policy: string
    readOnly: boolean
    requiredPermission: string | null
  }>
}

export type AlertStatus = 'active' | 'acknowledged' | 'resolved'

export interface BusinessAlert {
  _id: string
  type:
    | 'low_stock'
    | 'unusual_sales'
    | 'pending_orders'
    | 'overdue_payments'
    | 'pending_approvals'
  severity: 'info' | 'warning' | 'critical'
  title: string
  message: string
  explanation?: string
  recommendedAction?: string
  metadata?: Record<string, unknown>
  status: AlertStatus
  detectedAt: string
  createdAt: string
}

export interface MonitoringResult {
  businessId: string
  alertsCreated: number
}

export interface BusinessMemory {
  _id: string
  key: string
  value: string
  category: 'preference' | 'instruction' | 'workflow'
  confirmed: boolean
  expiresAt?: string | null
  createdAt: string
  updatedAt: string
}

export interface UpsertBusinessMemoryInput {
  key: string
  value: string
  category?: 'preference' | 'instruction' | 'workflow'
  confirmed?: boolean
  retentionDays?: number
}

export const createAgentTask = async (
  request: string,
  execute = true
): Promise<AgentTask> => {
  const response = await api.post('/ai/tasks', { request, execute })
  return response.data.data
}

export const listAgentTasks = async (
  limit = 20
): Promise<AgentTaskSummary[]> => {
  const response = await api.get('/ai/tasks', { params: { limit } })
  return response.data.data
}

export const getAgentTask = async (
  taskId: string
): Promise<AgentTask & { executions: AgentTaskExecution[] }> => {
  const response = await api.get(`/ai/tasks/${taskId}`)
  return response.data.data
}

export const executeAgentTask = async (
  taskId: string
): Promise<AgentTask> => {
  const response = await api.post(`/ai/tasks/${taskId}/execute`)
  return response.data.data
}

export const resumeAgentTask = async (
  taskId: string
): Promise<AgentTask> => {
  const response = await api.post(`/ai/tasks/${taskId}/resume`)
  return response.data.data
}

export const cancelAgentTask = async (
  taskId: string
): Promise<AgentTask> => {
  const response = await api.post(`/ai/tasks/${taskId}/cancel`)
  return response.data.data
}

export const getAgentCapabilities = async (): Promise<AgentCapability[]> => {
  const response = await api.get('/ai/capabilities')
  return response.data.data
}

export const getBusinessAlerts = async (
  limit = 50
): Promise<BusinessAlert[]> => {
  const response = await api.get('/ai/alerts', { params: { limit } })
  return response.data.data
}

export const acknowledgeBusinessAlert = async (
  alertId: string
): Promise<BusinessAlert> => {
  const response = await api.patch(`/ai/alerts/${alertId}/acknowledge`)
  return response.data.data
}

export const runBusinessMonitoring = async (): Promise<MonitoringResult> => {
  const response = await api.post('/ai/monitoring/run')
  return response.data.data
}

export const getBusinessMemory = async (): Promise<BusinessMemory[]> => {
  const response = await api.get('/ai/memory')
  return response.data.data
}

export const upsertBusinessMemory = async (
  input: UpsertBusinessMemoryInput
): Promise<BusinessMemory> => {
  const response = await api.post('/ai/memory', input)
  return response.data.data
}

export const confirmBusinessMemory = async (
  memoryId: string
): Promise<BusinessMemory> => {
  const response = await api.patch(`/ai/memory/${memoryId}/confirm`)
  return response.data.data
}

export const deleteBusinessMemory = async (
  memoryId: string
): Promise<void> => {
  await api.delete(`/ai/memory/${memoryId}`)
}
