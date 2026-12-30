import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  Ban,
  Bell,
  Bot,
  BrainCircuit,
  CheckCircle2,
  Clock,
  Database,
  History,
  Info,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react'

import { PERMISSIONS } from '../config/permissions'
import { usePermissions } from '../context/PermissionContext'
import { getApiErrorMessage } from '../services/api'
import {
  getRecentAIActivities,
  type AIActivity,
} from '../services/aiActivityService'
import {
  acknowledgeBusinessAlert,
  cancelAgentTask,
  confirmBusinessMemory,
  createAgentTask,
  deleteBusinessMemory,
  executeAgentTask,
  getAgentCapabilities,
  getAgentTask,
  getBusinessAlerts,
  getBusinessMemory,
  listAgentTasks,
  resumeAgentTask,
  runBusinessMonitoring,
  upsertBusinessMemory,
  type AgentCapability,
  type AgentTask,
  type AgentTaskExecution,
  type AgentTaskStatus,
  type AgentTaskSummary,
  type BusinessAlert,
  type BusinessMemory,
} from '../services/aiOperationsService'

type TabKey = 'tasks' | 'alerts' | 'activity' | 'memory'

const tabConfig: Array<{
  key: TabKey
  label: string
  icon: typeof Bot
}> = [
  { key: 'tasks', label: 'Tasks', icon: Bot },
  { key: 'alerts', label: 'Alerts', icon: Bell },
  { key: 'activity', label: 'Activity', icon: History },
  { key: 'memory', label: 'Memory', icon: Database },
]

const taskStatusStyles: Record<AgentTaskStatus, string> = {
  pending: 'bg-slate-700 text-slate-300',
  planning: 'bg-blue-500/10 text-blue-400',
  awaiting_approval: 'bg-amber-500/10 text-amber-400',
  executing: 'bg-violet-500/10 text-violet-400',
  completed: 'bg-emerald-500/10 text-emerald-400',
  failed: 'bg-red-500/10 text-red-400',
  rejected: 'bg-red-500/10 text-red-400',
  cancelled: 'bg-slate-700 text-slate-400',
}

const stepStatusStyles: Record<string, string> = {
  pending: 'bg-slate-700 text-slate-300',
  running: 'bg-violet-500/10 text-violet-400',
  completed: 'bg-emerald-500/10 text-emerald-400',
  failed: 'bg-red-500/10 text-red-400',
  awaiting_approval: 'bg-amber-500/10 text-amber-400',
  skipped: 'bg-slate-700 text-slate-400',
}

const riskStyles: Record<string, string> = {
  low: 'bg-emerald-500/10 text-emerald-400',
  medium: 'bg-amber-500/10 text-amber-400',
  high: 'bg-red-500/10 text-red-400',
}

const severityStyles: Record<BusinessAlert['severity'], string> = {
  info: 'bg-blue-500/10 text-blue-400',
  warning: 'bg-amber-500/10 text-amber-400',
  critical: 'bg-red-500/10 text-red-400',
}

const alertStatusStyles: Record<BusinessAlert['status'], string> = {
  active: 'bg-amber-500/10 text-amber-400',
  acknowledged: 'bg-blue-500/10 text-blue-400',
  resolved: 'bg-emerald-500/10 text-emerald-400',
}

const activityStatusStyles: Record<AIActivity['status'], string> = {
  success: 'bg-emerald-500/10 text-emerald-400',
  failed: 'bg-red-500/10 text-red-400',
  pending: 'bg-amber-500/10 text-amber-400',
}

const formatDate = (value?: string | null) => {
  if (!value) return '—'

  return new Date(value).toLocaleString('en-LK', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

const formatLabel = (value: string) =>
  value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')

const isTerminalTask = (status: AgentTaskStatus) =>
  ['completed', 'failed', 'rejected', 'cancelled'].includes(status)

function AIOperationsPage() {
  const { hasPermission, hasRole } = usePermissions()
  const [tab, setTab] = useState<TabKey>('tasks')

  const [tasks, setTasks] = useState<AgentTaskSummary[]>([])
  const [selectedTask, setSelectedTask] = useState<
    (AgentTask & { executions: AgentTaskExecution[] }) | null
  >(null)
  const [capabilities, setCapabilities] = useState<AgentCapability[]>([])
  const [alerts, setAlerts] = useState<BusinessAlert[]>([])
  const [activities, setActivities] = useState<AIActivity[]>([])
  const [memories, setMemories] = useState<BusinessMemory[]>([])

  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [busyAction, setBusyAction] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [request, setRequest] = useState('')
  const [executeNow, setExecuteNow] = useState(true)
  const [submittingTask, setSubmittingTask] = useState(false)

  const [memoryForm, setMemoryForm] = useState({
    key: '',
    value: '',
    category: 'preference' as BusinessMemory['category'],
    confirmed: true,
  })

  const canUpdateSettings = hasPermission(PERMISSIONS.SETTINGS_UPDATE)
  const canViewMemory = hasPermission(PERMISSIONS.SETTINGS_VIEW)
  const canRunMonitoring =
    hasRole('owner', 'admin') && canUpdateSettings

  const loadAll = useCallback(async () => {
    try {
      setLoading(true)
      setError('')

      const [
        taskData,
        capabilityData,
        alertData,
        activityData,
      ] = await Promise.all([
        listAgentTasks(30),
        getAgentCapabilities(),
        getBusinessAlerts(50),
        getRecentAIActivities(20),
      ])

      setTasks(taskData)
      setCapabilities(capabilityData)
      setAlerts(alertData)
      setActivities(activityData)

      if (canViewMemory) {
        setMemories(await getBusinessMemory())
      }
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(
          err,
          'Unable to load AI operations data. Please try again.'
        )
      )
    } finally {
      setLoading(false)
    }
  }, [canViewMemory])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const loadTaskDetail = useCallback(async (taskId: string) => {
    try {
      setDetailLoading(true)
      setError('')
      const detail = await getAgentTask(taskId)
      setSelectedTask(detail)
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Unable to load AI task details.'))
    } finally {
      setDetailLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!selectedTask) return

    const pending = selectedTask.status === 'executing' ||
      selectedTask.status === 'planning'

    if (!pending) return

    const timer = window.setTimeout(() => {
      void loadTaskDetail(selectedTask.taskId)
    }, 2000)

    return () => window.clearTimeout(timer)
  }, [selectedTask, loadTaskDetail])

  const activeAlertCount = useMemo(
    () => alerts.filter((alert) => alert.status === 'active').length,
    [alerts]
  )

  const handleCreateTask = async (event: FormEvent) => {
    event.preventDefault()

    if (!request.trim()) {
      setError('Describe what you want the AI operations agent to do.')
      return
    }

    try {
      setSubmittingTask(true)
      setError('')
      setSuccess('')

      const task = await createAgentTask(request.trim(), executeNow)
      setRequest('')
      setSuccess(
        executeNow
          ? 'AI task created and executed.'
          : 'AI task planned and ready to execute.'
      )

      await loadAll()
      setSelectedTask({ ...task, executions: [] })
      if (executeNow) {
        await loadTaskDetail(task.taskId)
      }
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Unable to create the AI task.'))
    } finally {
      setSubmittingTask(false)
    }
  }

  const handleTaskAction = async (
    taskId: string,
    action: 'execute' | 'resume' | 'cancel'
  ) => {
    try {
      setBusyAction(`${action}-${taskId}`)
      setError('')
      setSuccess('')

      if (action === 'execute') {
        await executeAgentTask(taskId)
      } else if (action === 'resume') {
        await resumeAgentTask(taskId)
      } else {
        await cancelAgentTask(taskId)
      }

      setSuccess(`Task ${action === 'cancel' ? 'cancelled' : `${action}d`}.`)
      await loadAll()
      await loadTaskDetail(taskId)
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Unable to update the AI task.'))
    } finally {
      setBusyAction('')
    }
  }

  const handleAcknowledgeAlert = async (alertId: string) => {
    try {
      setBusyAction(`alert-${alertId}`)
      setError('')
      setSuccess('')

      const updated = await acknowledgeBusinessAlert(alertId)
      setAlerts((previous) =>
        previous.map((alert) =>
          alert._id === updated._id ? updated : alert
        )
      )
      setSuccess('Alert acknowledged.')
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Unable to acknowledge the alert.'))
    } finally {
      setBusyAction('')
    }
  }

  const handleRunMonitoring = async () => {
    try {
      setBusyAction('monitoring')
      setError('')
      setSuccess('')

      const result = await runBusinessMonitoring()
      setAlerts(await getBusinessAlerts(50))
      setSuccess(
        `Monitoring scan completed: ${result.alertsCreated} new alert(s) created.`
      )
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Unable to run monitoring.'))
    } finally {
      setBusyAction('')
    }
  }

  const handleUpsertMemory = async (event: FormEvent) => {
    event.preventDefault()

    if (!memoryForm.key.trim() || !memoryForm.value.trim()) {
      setError('Both memory key and value are required.')
      return
    }

    try {
      setBusyAction('memory-save')
      setError('')
      setSuccess('')

      await upsertBusinessMemory({
        key: memoryForm.key.trim(),
        value: memoryForm.value.trim(),
        category: memoryForm.category,
        confirmed: memoryForm.confirmed,
      })

      setMemoryForm({
        key: '',
        value: '',
        category: 'preference',
        confirmed: true,
      })
      setMemories(await getBusinessMemory())
      setSuccess('Business memory saved.')
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Unable to save business memory.'))
    } finally {
      setBusyAction('')
    }
  }

  const handleConfirmMemory = async (memoryId: string) => {
    try {
      setBusyAction(`memory-confirm-${memoryId}`)
      setError('')
      setSuccess('')

      await confirmBusinessMemory(memoryId)
      setMemories(await getBusinessMemory())
      setSuccess('Business memory confirmed.')
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Unable to confirm business memory.'))
    } finally {
      setBusyAction('')
    }
  }

  const handleDeleteMemory = async (memoryId: string) => {
    try {
      setBusyAction(`memory-delete-${memoryId}`)
      setError('')
      setSuccess('')

      await deleteBusinessMemory(memoryId)
      setMemories((previous) =>
        previous.filter((memory) => memory._id !== memoryId)
      )
      setSuccess('Business memory deleted.')
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Unable to delete business memory.'))
    } finally {
      setBusyAction('')
    }
  }

  return (
    <div className="space-y-7">
      <section className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            AI Operations
          </h1>

          <p className="mt-2 text-sm text-slate-400">
            Plan, execute, and supervise autonomous business operations with
            human approval control.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-violet-500/20 bg-violet-500/5 px-4 py-2.5">
          <ShieldCheck size={18} className="text-violet-400" />
          <span className="text-sm text-violet-300">
            {activeAlertCount} active alert{activeAlertCount === 1 ? '' : 's'}
          </span>
        </div>
      </section>

      {error && (
        <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-4">
          <p className="text-sm text-red-400">{error}</p>
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-4">
          <p className="text-sm text-emerald-400">{success}</p>
        </div>
      )}

      <section className="flex flex-wrap gap-2 rounded-xl border border-slate-800 bg-slate-950 p-2">
        {tabConfig.map((item) => {
          const Icon = item.icon
          const isActive = tab === item.key

          return (
            <button
              key={item.key}
              onClick={() => setTab(item.key)}
              className={`flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition ${
                isActive
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <Icon size={17} />
              {item.label}
              {item.key === 'alerts' && activeAlertCount > 0 && (
                <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-xs text-amber-300">
                  {activeAlertCount}
                </span>
              )}
            </button>
          )
        })}
      </section>

      {loading ? (
        <div className="rounded-xl border border-slate-800 bg-slate-950 py-16 text-center">
          <RefreshCw
            size={28}
            className="mx-auto animate-spin text-violet-400"
          />
          <p className="mt-3 text-sm text-slate-400">
            Loading AI operations...
          </p>
        </div>
      ) : (
        <>
          {tab === 'tasks' && (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              <div className="space-y-6 xl:col-span-4">
                <form
                  onSubmit={(event) => void handleCreateTask(event)}
                  className="rounded-xl border border-slate-800 bg-slate-950 p-5"
                >
                  <div className="flex items-center gap-2">
                    <Sparkles size={18} className="text-violet-400" />
                    <h2 className="font-semibold text-white">
                      New AI Task
                    </h2>
                  </div>

                  <p className="mt-2 text-sm text-slate-400">
                    Describe an operational goal. High-impact actions will be
                    prepared for human approval.
                  </p>

                  <textarea
                    value={request}
                    onChange={(event) => setRequest(event.target.value)}
                    rows={4}
                    placeholder="Example: Check low stock and prepare restock requests for every product that needs it."
                    className="mt-4 w-full resize-y rounded-lg border border-slate-700 bg-slate-900 p-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-violet-500"
                  />

                  <label className="mt-4 flex items-center gap-3 text-sm text-slate-300">
                    <input
                      type="checkbox"
                      checked={executeNow}
                      onChange={(event) =>
                        setExecuteNow(event.target.checked)
                      }
                      className="h-4 w-4 rounded border-slate-600 bg-slate-900 accent-violet-600"
                    />
                    Plan and execute immediately
                  </label>

                  <button
                    type="submit"
                    disabled={submittingTask}
                    className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-violet-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:opacity-50"
                  >
                    {submittingTask ? (
                      <RefreshCw size={17} className="animate-spin" />
                    ) : (
                      <Play size={17} />
                    )}
                    {submittingTask ? 'Running...' : 'Create AI Task'}
                  </button>
                </form>

                <div className="rounded-xl border border-slate-800 bg-slate-950 p-5">
                  <h2 className="font-semibold text-white">
                    Registered Capabilities
                  </h2>

                  <p className="mt-1 text-xs text-slate-500">
                    The agent can only use these permission-checked tools.
                  </p>

                  <div className="mt-4 space-y-2">
                    {capabilities.map((capability) => (
                      <div
                        key={capability.capability}
                        className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900 px-3 py-2"
                      >
                        <span className="text-sm text-slate-300">
                          {capability.label}
                        </span>
                        <span className="text-xs text-slate-500">
                          {capability.tools.length} tool
                          {capability.tools.length === 1 ? '' : 's'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-6 xl:col-span-5">
                <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
                  <div className="flex items-center justify-between border-b border-slate-800 p-5">
                    <div>
                      <h2 className="font-semibold text-white">AI Tasks</h2>
                      <p className="mt-1 text-xs text-slate-500">
                        {tasks.length} recent task{tasks.length === 1 ? '' : 's'}
                      </p>
                    </div>

                    <button
                      onClick={() => void loadAll()}
                      disabled={loading}
                      title="Refresh AI tasks"
                      className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                    >
                      <RefreshCw size={17} />
                    </button>
                  </div>

                  <div className="max-h-[640px] divide-y divide-slate-800 overflow-y-auto">
                    {tasks.map((task) => (
                      <button
                        key={task.taskId}
                        onClick={() => void loadTaskDetail(task.taskId)}
                        className={`w-full p-4 text-left transition hover:bg-slate-900/70 ${
                          selectedTask?.taskId === task.taskId
                            ? 'bg-slate-900'
                            : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <p className="line-clamp-2 text-sm font-medium text-white">
                            {task.request}
                          </p>

                          <span
                            className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${taskStatusStyles[task.status]}`}
                          >
                            {formatLabel(task.status)}
                          </span>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                          <span>{task.stepCount} steps</span>
                          <span>•</span>
                          <span>{task.approvalCount} approvals</span>
                          <span>•</span>
                          <span>{formatDate(task.createdAt)}</span>
                        </div>
                      </button>
                    ))}

                    {tasks.length === 0 && (
                      <div className="py-12 text-center">
                        <Bot size={28} className="mx-auto text-slate-600" />
                        <p className="mt-3 text-sm text-slate-400">
                          No AI tasks yet.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="xl:col-span-3">
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-5">
                  {detailLoading ? (
                    <div className="py-12 text-center">
                      <RefreshCw
                        size={24}
                        className="mx-auto animate-spin text-violet-400"
                      />
                      <p className="mt-3 text-sm text-slate-400">
                        Loading task...
                      </p>
                    </div>
                  ) : selectedTask ? (
                    <div className="space-y-5">
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <h2 className="font-semibold text-white">
                            Task Details
                          </h2>

                          <span
                            className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${taskStatusStyles[selectedTask.status]}`}
                          >
                            {formatLabel(selectedTask.status)}
                          </span>
                        </div>

                        <p className="mt-3 text-sm text-slate-300">
                          {selectedTask.request}
                        </p>

                        {selectedTask.goal && (
                          <p className="mt-2 text-xs text-slate-500">
                            Goal: {selectedTask.goal}
                          </p>
                        )}

                        {selectedTask.summary && (
                          <div className="mt-3 rounded-lg border border-slate-800 bg-slate-900 p-3">
                            <p className="text-xs font-medium text-slate-400">
                              Summary
                            </p>
                            <p className="mt-1 text-sm text-slate-300">
                              {selectedTask.summary}
                            </p>
                          </div>
                        )}

                        {(selectedTask.error || selectedTask.errors.length > 0) && (
                          <div className="mt-3 rounded-lg border border-red-500/20 bg-red-500/5 p-3">
                            <p className="text-sm text-red-400">
                              {selectedTask.error ??
                                selectedTask.errors.join(', ')}
                            </p>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {['pending', 'failed'].includes(selectedTask.status) && (
                          <button
                            onClick={() =>
                              void handleTaskAction(
                                selectedTask.taskId,
                                'execute'
                              )
                            }
                            disabled={Boolean(busyAction)}
                            className="flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
                          >
                            <Play size={14} />
                            Execute
                          </button>
                        )}

                        {selectedTask.status === 'awaiting_approval' && (
                          <button
                            onClick={() =>
                              void handleTaskAction(
                                selectedTask.taskId,
                                'resume'
                              )
                            }
                            disabled={Boolean(busyAction)}
                            className="flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                          >
                            <RotateCcw size={14} />
                            Resume
                          </button>
                        )}

                        {!isTerminalTask(selectedTask.status) && (
                          <button
                            onClick={() =>
                              void handleTaskAction(
                                selectedTask.taskId,
                                'cancel'
                              )
                            }
                            disabled={Boolean(busyAction)}
                            className="flex items-center gap-1.5 rounded-lg border border-red-500/30 px-3 py-2 text-xs font-semibold text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                          >
                            <Ban size={14} />
                            Cancel
                          </button>
                        )}

                        <button
                          onClick={() =>
                            void loadTaskDetail(selectedTask.taskId)
                          }
                          disabled={detailLoading}
                          title="Refresh task details"
                          className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                        >
                          <RefreshCw size={14} />
                        </button>
                      </div>

                      <div>
                        <h3 className="text-sm font-semibold text-white">
                          Plan Steps
                        </h3>

                        <div className="mt-3 space-y-3">
                          {selectedTask.plan.map((step) => (
                            <div
                              key={`${step.stepId}-${step.title}`}
                              className="rounded-lg border border-slate-800 bg-slate-900 p-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-sm font-medium text-white">
                                  {step.title}
                                </p>

                                <span
                                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${stepStatusStyles[step.status] ?? stepStatusStyles.pending}`}
                                >
                                  {formatLabel(step.status)}
                                </span>
                              </div>

                              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                                <span>{step.toolName ?? 'Analysis step'}</span>
                                {step.capability && (
                                  <>
                                    <span>•</span>
                                    <span>{formatLabel(step.capability)}</span>
                                  </>
                                )}
                                <span
                                  className={`rounded-full px-2 py-0.5 ${riskStyles[step.risk]}`}
                                >
                                  {step.risk} risk
                                </span>
                                {step.durationMs !== null &&
                                  step.durationMs !== undefined && (
                                    <>
                                      <span>•</span>
                                      <span>{step.durationMs}ms</span>
                                    </>
                                  )}
                              </div>

                              {step.error && (
                                <p className="mt-2 text-xs text-red-400">
                                  {step.error}
                                </p>
                              )}

                              {step.result !== undefined && step.result !== null && (
                                <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded border border-slate-800 bg-slate-950 p-2 text-[11px] text-slate-400">
                                  {JSON.stringify(step.result, null, 2)}
                                </pre>
                              )}
                            </div>
                          ))}

                          {selectedTask.plan.length === 0 && (
                            <p className="text-sm text-slate-500">
                              No plan steps recorded.
                            </p>
                          )}
                        </div>
                      </div>

                      {selectedTask.approvals.length > 0 && (
                        <div>
                          <h3 className="text-sm font-semibold text-white">
                            Approvals
                          </h3>

                          <div className="mt-3 space-y-2">
                            {selectedTask.approvals.map((approval) => (
                              <Link
                                key={approval.approvalId}
                                to="/approvals"
                                className="block rounded-lg border border-slate-800 bg-slate-900 p-3 transition hover:border-violet-500/40"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-xs font-medium text-slate-200">
                                    {approval.title ?? 'Approval request'}
                                  </p>

                                  <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] capitalize text-slate-300">
                                    {approval.status}
                                  </span>
                                </div>

                                {approval.stepId && (
                                  <p className="mt-1 text-[11px] text-slate-500">
                                    Step: {approval.stepId}
                                  </p>
                                )}
                              </Link>
                            ))}
                          </div>
                        </div>
                      )}

                      <div>
                        <h3 className="text-sm font-semibold text-white">
                          Execution Audit
                        </h3>

                        {selectedTask.executions.length === 0 ? (
                          <p className="mt-2 text-xs text-slate-500">
                            No tool executions recorded yet.
                          </p>
                        ) : (
                          <div className="mt-3 space-y-2">
                            {selectedTask.executions.map((execution) => (
                              <div
                                key={execution._id}
                                className="rounded-lg border border-slate-800 bg-slate-900 p-3"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-xs font-medium text-slate-200">
                                    {execution.toolName}
                                  </p>

                                  <span className="text-[10px] capitalize text-slate-400">
                                    {execution.status}
                                  </span>
                                </div>

                                <p className="mt-1 text-[11px] text-slate-500">
                                  {execution.stepId} • {execution.durationMs ?? 0}ms
                                </p>

                                {execution.error && (
                                  <p className="mt-1 text-[11px] text-red-400">
                                    {execution.error}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="py-12 text-center">
                      <Bot size={28} className="mx-auto text-slate-600" />
                      <p className="mt-3 text-sm text-slate-400">
                        Select a task to inspect its plan, approvals, and
                        execution audit.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'alerts' && (
            <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
              <div className="flex flex-col justify-between gap-4 border-b border-slate-800 p-5 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-lg font-semibold text-white">
                    Proactive Business Alerts
                  </h2>
                  <p className="mt-1 text-sm text-slate-400">
                    Threshold-based monitoring for stock, sales, orders,
                    payments, and approvals.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {canRunMonitoring && (
                    <button
                      onClick={() => void handleRunMonitoring()}
                      disabled={busyAction === 'monitoring'}
                      className="flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
                    >
                      {busyAction === 'monitoring' ? (
                        <RefreshCw size={16} className="animate-spin" />
                      ) : (
                        <Activity size={16} />
                      )}
                      Run Scan
                    </button>
                  )}

                  <button
                    onClick={() => void loadAll()}
                    title="Refresh alerts"
                    className="rounded-lg border border-slate-700 p-2.5 text-slate-300 hover:bg-slate-800"
                  >
                    <RefreshCw size={17} />
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-800">
                {alerts.map((alert) => (
                  <div
                    key={alert._id}
                    className="flex flex-col gap-4 p-5 lg:flex-row lg:items-start lg:justify-between"
                  >
                    <div className="flex items-start gap-4">
                      <div
                        className={`rounded-xl p-3 ${severityStyles[alert.severity]}`}
                      >
                        <AlertTriangle size={20} />
                      </div>

                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-white">
                            {alert.title}
                          </h3>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${severityStyles[alert.severity]}`}
                          >
                            {alert.severity}
                          </span>
                        </div>

                        <p className="mt-1 text-sm text-slate-400">
                          {alert.message}
                        </p>

                        {alert.explanation && (
                          <p className="mt-2 text-xs text-slate-500">
                            Why it matters: {alert.explanation}
                          </p>
                        )}

                        {alert.recommendedAction && (
                          <p className="mt-1 text-xs text-violet-300">
                            Recommended action: {alert.recommendedAction}
                          </p>
                        )}

                        <p className="mt-2 text-xs text-slate-500">
                          {formatLabel(alert.type)} •{' '}
                          {formatDate(alert.detectedAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${alertStatusStyles[alert.status]}`}
                      >
                        {formatLabel(alert.status)}
                      </span>

                      {alert.status === 'active' && (
                        <button
                          onClick={() =>
                            void handleAcknowledgeAlert(alert._id)
                          }
                          disabled={busyAction === `alert-${alert._id}`}
                          className="rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                        >
                          Acknowledge
                        </button>
                      )}
                    </div>
                  </div>
                ))}

                {alerts.length === 0 && (
                  <div className="py-14 text-center">
                    <CheckCircle2
                      size={32}
                      className="mx-auto text-emerald-500"
                    />
                    <p className="mt-3 font-medium text-white">
                      No alerts detected
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      Business metrics are within configured thresholds.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'activity' && (
            <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
              <div className="flex items-center justify-between border-b border-slate-800 p-5">
                <div>
                  <h2 className="text-lg font-semibold text-white">
                    AI Activity Log
                  </h2>
                  <p className="mt-1 text-sm text-slate-400">
                    Audit trail of agent and tool activity for your business.
                  </p>
                </div>

                <button
                  onClick={() => void loadAll()}
                  title="Refresh AI activity"
                  className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800"
                >
                  <RefreshCw size={17} />
                </button>
              </div>

              <div className="divide-y divide-slate-800">
                {activities.map((activity) => (
                  <div
                    key={activity._id}
                    className="flex items-start justify-between gap-4 p-4"
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`mt-0.5 rounded-lg p-2 ${activityStatusStyles[activity.status]}`}
                      >
                        {activity.status === 'success' ? (
                          <CheckCircle2 size={16} />
                        ) : activity.status === 'failed' ? (
                          <XCircle size={16} />
                        ) : (
                          <Clock size={16} />
                        )}
                      </div>

                      <div>
                        <p className="text-sm font-medium text-white">
                          {activity.action}
                        </p>
                        <p className="mt-1 text-sm text-slate-400">
                          {activity.description}
                        </p>

                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          {activity.capability && (
                            <span className="rounded-full bg-slate-800 px-2 py-0.5 text-slate-300">
                              {formatLabel(activity.capability)}
                            </span>
                          )}
                          {activity.risk && (
                            <span
                              className={`rounded-full px-2 py-0.5 ${riskStyles[activity.risk]}`}
                            >
                              {activity.risk} risk
                            </span>
                          )}
                          {activity.durationMs !== null &&
                            activity.durationMs !== undefined && (
                              <span>{activity.durationMs}ms</span>
                            )}
                          {activity.stepId && (
                            <span>Step: {activity.stepId}</span>
                          )}
                          <span>{formatDate(activity.createdAt)}</span>
                        </div>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium capitalize ${activityStatusStyles[activity.status]}`}
                    >
                      {activity.status}
                    </span>
                  </div>
                ))}

                {activities.length === 0 && (
                  <div className="py-14 text-center">
                    <History size={32} className="mx-auto text-slate-600" />
                    <p className="mt-3 text-sm text-slate-400">
                      No AI activity recorded yet.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'memory' && (
            <>
              {!canViewMemory ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-6">
                  <div className="flex items-start gap-3">
                    <Info size={20} className="mt-0.5 text-slate-400" />
                    <div>
                      <h2 className="font-semibold text-white">
                        Business Memory
                      </h2>
                      <p className="mt-1 text-sm text-slate-400">
                        You need the settings view permission to inspect
                        business preferences, instructions, and workflows.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                  <div className="xl:col-span-5">
                    <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
                      <div className="flex items-center justify-between border-b border-slate-800 p-5">
                        <div>
                          <h2 className="font-semibold text-white">
                            Business Memory
                          </h2>
                          <p className="mt-1 text-xs text-slate-500">
                            Persistent context the AI uses for your business.
                          </p>
                        </div>

                        <button
                          onClick={() => void loadAll()}
                          title="Refresh business memory"
                          className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800"
                        >
                          <RefreshCw size={16} />
                        </button>
                      </div>

                      <div className="divide-y divide-slate-800">
                        {memories.map((memory) => (
                          <div key={memory._id} className="p-4">
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <p className="text-sm font-medium text-white">
                                  {memory.key}
                                </p>
                                <p className="mt-1 text-sm text-slate-400">
                                  {memory.value}
                                </p>
                              </div>

                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                  memory.confirmed
                                    ? 'bg-emerald-500/10 text-emerald-400'
                                    : 'bg-amber-500/10 text-amber-400'
                                }`}
                              >
                                {memory.confirmed ? 'Confirmed' : 'Unconfirmed'}
                              </span>
                            </div>

                            <div className="mt-2 flex items-center justify-between gap-2">
                              <p className="text-xs text-slate-500">
                                {formatLabel(memory.category)} • Updated{' '}
                                {formatDate(memory.updatedAt)}
                              </p>

                              {canUpdateSettings && (
                                <div className="flex items-center gap-1.5">
                                  {!memory.confirmed && (
                                    <button
                                      onClick={() =>
                                        void handleConfirmMemory(memory._id)
                                      }
                                      disabled={
                                        busyAction ===
                                        `memory-confirm-${memory._id}`
                                      }
                                      className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                                    >
                                      Confirm
                                    </button>
                                  )}

                                  <button
                                    onClick={() =>
                                      void handleDeleteMemory(memory._id)
                                    }
                                    disabled={
                                      busyAction ===
                                      `memory-delete-${memory._id}`
                                    }
                                    title="Delete memory"
                                    className="rounded-lg border border-red-500/30 p-1.5 text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        ))}

                        {memories.length === 0 && (
                          <div className="py-12 text-center">
                            <BrainCircuit
                              size={28}
                              className="mx-auto text-slate-600"
                            />
                            <p className="mt-3 text-sm text-slate-400">
                              No business memory saved yet.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="xl:col-span-7">
                    <div className="rounded-xl border border-slate-800 bg-slate-950 p-5">
                      <div className="flex items-center gap-2">
                        <Plus size={18} className="text-violet-400" />
                        <h2 className="font-semibold text-white">
                          Save Memory Item
                        </h2>
                      </div>

                      <p className="mt-2 text-sm text-slate-400">
                        Store preferences, operating instructions, or repeatable
                        workflows for the AI agent.
                      </p>

                      {!canUpdateSettings ? (
                        <div className="mt-4 rounded-lg border border-slate-800 bg-slate-900 p-4 text-sm text-slate-400">
                          Only an Owner or Admin with settings update
                          permission can modify business memory.
                        </div>
                      ) : (
                        <form
                          onSubmit={(event) => void handleUpsertMemory(event)}
                          className="mt-5 space-y-4"
                        >
                          <div>
                            <label className="text-xs font-medium text-slate-400">
                              Key
                            </label>
                            <input
                              value={memoryForm.key}
                              onChange={(event) =>
                                setMemoryForm((previous) => ({
                                  ...previous,
                                  key: event.target.value,
                                }))
                              }
                              placeholder="e.g. restock_policy"
                              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-violet-500"
                            />
                          </div>

                          <div>
                            <label className="text-xs font-medium text-slate-400">
                              Value
                            </label>
                            <textarea
                              value={memoryForm.value}
                              onChange={(event) =>
                                setMemoryForm((previous) => ({
                                  ...previous,
                                  value: event.target.value,
                                }))
                              }
                              rows={3}
                              placeholder="e.g. Always restock low-stock items to 2x reorder level."
                              className="mt-1.5 w-full resize-y rounded-lg border border-slate-700 bg-slate-900 p-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-violet-500"
                            />
                          </div>

                          <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                              <label className="text-xs font-medium text-slate-400">
                                Category
                              </label>
                              <select
                                value={memoryForm.category}
                                onChange={(event) =>
                                  setMemoryForm((previous) => ({
                                    ...previous,
                                    category: event.target
                                      .value as BusinessMemory['category'],
                                  }))
                                }
                                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white outline-none focus:border-violet-500"
                              >
                                <option value="preference">Preference</option>
                                <option value="instruction">Instruction</option>
                                <option value="workflow">Workflow</option>
                              </select>
                            </div>

                            <label className="flex items-center gap-3 self-end pb-3 text-sm text-slate-300">
                              <input
                                type="checkbox"
                                checked={memoryForm.confirmed}
                                onChange={(event) =>
                                  setMemoryForm((previous) => ({
                                    ...previous,
                                    confirmed: event.target.checked,
                                  }))
                                }
                                className="h-4 w-4 rounded border-slate-600 bg-slate-900 accent-violet-600"
                              />
                              Confirmed
                            </label>
                          </div>

                          <button
                            type="submit"
                            disabled={busyAction === 'memory-save'}
                            className="flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
                          >
                            {busyAction === 'memory-save' ? (
                              <RefreshCw
                                size={16}
                                className="animate-spin"
                              />
                            ) : (
                              <Plus size={16} />
                            )}
                            Save Memory
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}

export default AIOperationsPage
