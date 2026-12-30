
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
  ShoppingCart,
  Package,
  Search,
  AlertTriangle,
  Eye,
  FileCheck,
  RefreshCw,
} from 'lucide-react'

import { PERMISSIONS } from '../config/permissions'
import { usePermissions } from '../context/PermissionContext'
import PermissionGuard from '../components/PermissionGuard'
import { getApiErrorMessage } from '../services/api'
import {
  getApprovals,
  approveRequest,
  rejectRequest,
  type Approval,
  type ApprovalStatus,
} from '../services/approvalService'

type ApprovalFilter = 'all' | ApprovalStatus

const formatDate = (date: string) =>
  new Date(date).toLocaleString('en-LK', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })

const statusStyles: Record<ApprovalStatus, string> = {
  pending: 'bg-amber-500/10 text-amber-400',
  approved: 'bg-blue-500/10 text-blue-400',
  processing: 'bg-violet-500/10 text-violet-400',
  executed: 'bg-emerald-500/10 text-emerald-400',
  rejected: 'bg-red-500/10 text-red-400',
  failed: 'bg-red-500/10 text-red-400',
  expired: 'bg-slate-700 text-slate-300',
}

const riskStyles = {
  low: 'bg-emerald-500/10 text-emerald-400',
  medium: 'bg-amber-500/10 text-amber-400',
  high: 'bg-red-500/10 text-red-400',
}

function ApprovalsPage() {
  const { hasPermission, hasRole } = usePermissions()
  const [approvals, setApprovals] = useState<Approval[]>([])
  const [filter, setFilter] = useState<ApprovalFilter>('all')
  const [search, setSearch] = useState('')
  const [selectedApproval, setSelectedApproval] =
    useState<Approval | null>(null)

  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const loadApprovals = useCallback(async () => {
    try {
      setLoading(true)
      setError('')

      const data = await getApprovals()
      setApprovals(data)
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(
          err,
          'Unable to load approval requests. Please try again.'
        )
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadApprovals()
  }, [loadApprovals])

  const filteredApprovals = useMemo(() => {
    const query = search.toLowerCase()

    return approvals.filter((approval) => {
      const matchesFilter =
        filter === 'all' || approval.status === filter

      const matchesSearch =
        approval.title.toLowerCase().includes(query) ||
        approval.description.toLowerCase().includes(query) ||
        approval.type.toLowerCase().includes(query)

      return matchesFilter && matchesSearch
    })
  }, [approvals, filter, search])

  const pendingCount = approvals.filter(
    (item) => item.status === 'pending'
  ).length

  const approvedCount = approvals.filter(
    (item) =>
      item.status === 'approved' ||
      item.status === 'processing' ||
      item.status === 'executed'
  ).length

  const rejectedCount = approvals.filter(
    (item) =>
      item.status === 'rejected' ||
      item.status === 'failed' ||
      item.status === 'expired'
  ).length

  const handleDecision = async (
    approval: Approval,
    decision: 'approve' | 'reject'
  ) => {
    try {
      setProcessing(true)
      setError('')
      setSuccess('')

      const updated =
        decision === 'approve'
          ? await approveRequest(approval._id)
          : await rejectRequest(approval._id)

      setApprovals((previous) =>
        previous.map((item) =>
          item._id === updated._id ? updated : item
        )
      )

      setSelectedApproval(updated)

      setSuccess(
        decision === 'approve'
          ? 'Approval processed successfully.'
          : 'Approval request rejected.'
      )

      // Refresh populated data and current server status.
      await loadApprovals()
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(err, 'Unable to process this approval request.')
      )
    } finally {
      setProcessing(false)
    }
  }

  const getTypeIcon = (type: Approval['type']) =>
    type === 'inventory_stock_adjustment'
      ? Package
      : ShoppingCart

  const getTypeLabel = (type: Approval['type']) =>
    type === 'inventory_stock_adjustment'
      ? 'Inventory'
      : 'Order Management'

  const canApprove =
    hasRole('owner', 'admin') &&
    hasPermission(PERMISSIONS.APPROVALS_APPROVE)
  const canReject =
    hasRole('owner', 'admin') &&
    hasPermission(PERMISSIONS.APPROVALS_REJECT)

  return (
    <div className="space-y-7">

      {/* Header */}
      <section>
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold text-white sm:text-3xl">
              Approvals Management
            </h1>

            <p className="mt-2 text-sm text-slate-400">
              Review and manage actions that require your approval.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-4 py-2.5">
            <ShieldCheck size={18} className="text-emerald-400" />
            <span className="text-sm text-emerald-300">
              Backend approval enforcement enabled
            </span>
          </div>
        </div>
      </section>

      {/* Feedback */}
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

      {/* Statistics */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          {
            title: 'Pending Approvals',
            value: pendingCount,
            icon: Clock,
            color: 'text-amber-400',
            bg: 'bg-amber-500/10',
          },
          {
            title: 'Approved / Executed',
            value: approvedCount,
            icon: CheckCircle2,
            color: 'text-emerald-400',
            bg: 'bg-emerald-500/10',
          },
          {
            title: 'Rejected / Failed / Expired',
            value: rejectedCount,
            icon: XCircle,
            color: 'text-red-400',
            bg: 'bg-red-500/10',
          },
        ].map((stat) => {
          const Icon = stat.icon

          return (
            <div
              key={stat.title}
              className="rounded-xl border border-slate-800 bg-slate-950 p-5"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-400">
                  {stat.title}
                </p>

                <div className={`rounded-lg p-2 ${stat.bg}`}>
                  <Icon size={20} className={stat.color} />
                </div>
              </div>

              <h2 className="mt-4 text-3xl font-bold text-white">
                {stat.value}
              </h2>
            </div>
          )
        })}
      </section>

      {/* Approval Requests */}
      <section className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">

        <div className="flex flex-col gap-4 border-b border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-white">
                Approval Requests
              </h2>

              <p className="mt-1 text-sm text-slate-400">
                Review actual business operation requests.
              </p>
            </div>

            <button
              onClick={() => void loadApprovals()}
              disabled={loading}
              title="Refresh approval requests"
              className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw
                size={18}
                className={loading ? 'animate-spin' : ''}
              />
            </button>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />

              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search approval requests..."
                className="w-full rounded-lg border border-slate-700 bg-slate-900 py-2.5 pl-10 pr-4 text-sm text-white outline-none placeholder:text-slate-500 focus:border-violet-500"
              />
            </div>

            <select
              value={filter}
              onChange={(event) =>
                setFilter(event.target.value as ApprovalFilter)
              }
              className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm text-white outline-none focus:border-violet-500"
            >
              <option value="all">All Requests</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="processing">Processing</option>
              <option value="executed">Executed</option>
              <option value="rejected">Rejected</option>
              <option value="failed">Failed</option>
              <option value="expired">Expired</option>
            </select>
          </div>
        </div>

        <div className="divide-y divide-slate-800">

          {loading ? (
            <div className="py-14 text-center">
              <RefreshCw
                size={28}
                className="mx-auto animate-spin text-violet-400"
              />
              <p className="mt-3 text-sm text-slate-400">
                Loading approval requests...
              </p>
            </div>
          ) : filteredApprovals.map((approval) => {
            const Icon = getTypeIcon(approval.type)

            return (
              <div
                key={approval._id}
                className="flex flex-col gap-4 p-5 transition hover:bg-slate-900/50 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="flex items-start gap-4">
                  <div className="rounded-xl bg-violet-500/10 p-3">
                    <Icon size={22} className="text-violet-400" />
                  </div>

                  <div>
                    <h3 className="font-semibold text-white">
                      {approval.title}
                    </h3>

                    <p className="mt-1 text-sm text-slate-400">
                      {approval.description}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span>{getTypeLabel(approval.type)}</span>
                      <span>•</span>
                      <span>
                        {approval.requestedBy?.name ?? 'Unknown requester'}
                      </span>
                      <span>•</span>
                      <span>{formatDate(approval.createdAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-medium capitalize ${riskStyles[approval.risk]}`}
                  >
                    {approval.risk} risk
                  </span>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-medium capitalize ${statusStyles[approval.status]}`}
                  >
                    {approval.status}
                  </span>

                  <button
                    onClick={() => {
                      setSelectedApproval(approval)
                      setError('')
                      setSuccess('')
                    }}
                    className="flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 transition hover:bg-slate-800"
                  >
                    <Eye size={16} />
                    Review
                  </button>
                </div>
              </div>
            )
          })}

          {!loading && filteredApprovals.length === 0 && (
            <div className="py-14 text-center">
              <FileCheck
                size={32}
                className="mx-auto text-slate-500"
              />

              <p className="mt-3 font-medium text-white">
                No approval requests found
              </p>

              <p className="mt-1 text-sm text-slate-500">
                Try changing your search or filter.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Review Modal */}
      {selectedApproval && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/70 p-4">
          <div className="my-auto w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-950 p-6 shadow-2xl">

            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">
                Review Approval
              </h2>

              <button
                onClick={() => setSelectedApproval(null)}
                className="text-slate-400 hover:text-white"
              >
                <XCircle size={22} />
              </button>
            </div>

            <div className="mt-6 space-y-4">
              <div>
                <p className="text-xs text-slate-500">Action</p>
                <p className="mt-1 font-semibold text-white">
                  {selectedApproval.title}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">Description</p>
                <p className="mt-1 text-sm text-slate-300">
                  {selectedApproval.description}
                </p>
              </div>

              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500">Risk level</p>
                  <span
                    className={`mt-2 inline-block rounded-full px-3 py-1 text-xs capitalize ${riskStyles[selectedApproval.risk]}`}
                  >
                    {selectedApproval.risk}
                  </span>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Requested by</p>
                  <p className="mt-2 text-sm text-white">
                    {selectedApproval.requestedBy?.name ?? 'Unknown'}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs text-slate-500">Request ID</p>
                <p className="mt-1 break-all text-xs text-slate-400">
                  {selectedApproval._id}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">Expires</p>
                <p className="mt-1 text-sm text-slate-300">
                  {formatDate(selectedApproval.expiresAt)}
                </p>
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
                <p className="text-xs font-medium text-slate-400">
                  Proposed operation
                </p>

                <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-words text-xs text-slate-300">
                  {JSON.stringify(selectedApproval.payload, null, 2)}
                </pre>
              </div>

              {selectedApproval.risk === 'high' && (
                <div className="flex gap-3 rounded-lg border border-red-500/20 bg-red-500/5 p-3">
                  <AlertTriangle
                    size={20}
                    className="shrink-0 text-red-400"
                  />

                  <p className="text-xs leading-5 text-red-300">
                    This is a high-risk action. Carefully review its
                    details before making a decision.
                  </p>
                </div>
              )}

              {selectedApproval.executionResult && (
                <div className="rounded-lg border border-slate-700 bg-slate-900 p-3">
                  <p className="text-xs font-medium text-slate-400">
                    Execution result
                  </p>

                  <p className="mt-2 text-sm text-slate-300">
                    {selectedApproval.executionResult}
                  </p>
                </div>
              )}

              {selectedApproval.status === 'pending' ? (
                canApprove || canReject ? (
                  <div className="grid grid-cols-2 gap-3 pt-4">
                    <PermissionGuard
                      permission={PERMISSIONS.APPROVALS_REJECT}
                      roles={['owner', 'admin']}
                    >
                      <button
                        disabled={processing}
                        onClick={() =>
                          void handleDecision(selectedApproval, 'reject')
                        }
                        className="flex items-center justify-center gap-2 rounded-lg border border-red-500/30 px-4 py-3 text-sm font-semibold text-red-400 transition hover:bg-red-500/10 disabled:opacity-50"
                      >
                        <XCircle size={17} />
                        Reject
                      </button>
                    </PermissionGuard>

                    <PermissionGuard
                      permission={PERMISSIONS.APPROVALS_APPROVE}
                      roles={['owner', 'admin']}
                    >
                      <button
                        disabled={processing}
                        onClick={() =>
                          void handleDecision(selectedApproval, 'approve')
                        }
                        className="flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {processing ? (
                          <RefreshCw size={17} className="animate-spin" />
                        ) : (
                          <CheckCircle2 size={17} />
                        )}
                        {processing ? 'Processing...' : 'Approve'}
                      </button>
                    </PermissionGuard>
                  </div>
                ) : (
                  <div className="rounded-lg bg-slate-900 p-3 text-center text-sm text-slate-400">
                    You have view-only access. Only an Owner or Admin with
                    approval permissions can approve or reject requests.
                  </div>
                )
              ) : (
                <div className="rounded-lg bg-slate-900 p-3 text-center text-sm text-slate-300">
                  This request has already been reviewed or processed.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default ApprovalsPage
