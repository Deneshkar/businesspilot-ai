
import { useMemo, useState } from 'react'
import {
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
  ShoppingCart,
  Package,
  Mail,
  Search,
  AlertTriangle,
  Eye,
  FileCheck,
} from 'lucide-react'

type ApprovalStatus = 'pending' | 'approved' | 'rejected'

type Approval = {
  id: number
  title: string
  description: string
  type: string
  requestedBy: string
  date: string
  risk: 'Low' | 'Medium' | 'High'
  status: ApprovalStatus
}

const initialApprovals: Approval[] = [
  {
    id: 1,
    title: 'Purchase Order Request',
    description: 'Purchase 10 Samsung Galaxy A55 devices from supplier.',
    type: 'Purchasing',
    requestedBy: 'AI Assistant',
    date: 'Today',
    risk: 'High',
    status: 'pending',
  },
  {
    id: 2,
    title: 'Inventory Adjustment',
    description: 'Increase Kingston 256GB SSD stock by 15 units.',
    type: 'Inventory',
    requestedBy: 'AI Assistant',
    date: 'Today',
    risk: 'Medium',
    status: 'pending',
  },
  {
    id: 3,
    title: 'Customer Notification',
    description: 'Send an order-ready notification to a customer.',
    type: 'Communication',
    requestedBy: 'AI Assistant',
    date: 'Yesterday',
    risk: 'Low',
    status: 'pending',
  },
]

type ApprovalFilter = 'all' | ApprovalStatus

function ApprovalsPage() {
  const [approvals, setApprovals] = useState(initialApprovals)
  const [filter, setFilter] = useState<ApprovalFilter>('all')
  const [search, setSearch] = useState('')
  const [selectedApproval, setSelectedApproval] =
    useState<Approval | null>(null)

  const filteredApprovals = useMemo(() => {
    return approvals.filter((approval) => {
      const matchesFilter =
        filter === 'all' || approval.status === filter

      const matchesSearch =
        approval.title.toLowerCase().includes(search.toLowerCase()) ||
        approval.description.toLowerCase().includes(search.toLowerCase())

      return matchesFilter && matchesSearch
    })
  }, [approvals, filter, search])

  const pendingCount = approvals.filter(
    (item) => item.status === 'pending'
  ).length

  const approvedCount = approvals.filter(
    (item) => item.status === 'approved'
  ).length

  const rejectedCount = approvals.filter(
    (item) => item.status === 'rejected'
  ).length

  const updateApproval = (
    id: number,
    status: ApprovalStatus
  ) => {
    setApprovals((previous) =>
      previous.map((approval) =>
        approval.id === id
          ? { ...approval, status }
          : approval
      )
    )

    setSelectedApproval(null)
  }

  const getRiskStyle = (risk: Approval['risk']) => {
    switch (risk) {
      case 'High':
        return 'bg-red-500/10 text-red-400'
      case 'Medium':
        return 'bg-amber-500/10 text-amber-400'
      default:
        return 'bg-emerald-500/10 text-emerald-400'
    }
  }

  const getTypeIcon = (type: string) => {
    if (type === 'Purchasing') return ShoppingCart
    if (type === 'Inventory') return Package
    return Mail
  }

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
              Human oversight enabled
            </span>
          </div>
        </div>
      </section>

      {/* Demo Notice */}
      <div className="rounded-lg border border-blue-500/20 bg-blue-500/5 px-4 py-3">
        <p className="text-sm text-blue-300">
          Demonstration requests: These approval records are temporary
          frontend examples. Real approval workflows will be enforced
          by the backend.
        </p>
      </div>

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
            title: 'Approved',
            value: approvedCount,
            icon: CheckCircle2,
            color: 'text-emerald-400',
            bg: 'bg-emerald-500/10',
          },
          {
            title: 'Rejected',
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

          <div>
            <h2 className="text-lg font-semibold text-white">
              Approval Requests
            </h2>

            <p className="mt-1 text-sm text-slate-400">
              Review AI-proposed business operations.
            </p>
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
              <option value="rejected">Rejected</option>
            </select>

          </div>
        </div>

        <div className="divide-y divide-slate-800">

          {filteredApprovals.map((approval) => {
            const Icon = getTypeIcon(approval.type)

            return (
              <div
                key={approval.id}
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
                      <span>{approval.type}</span>
                      <span>•</span>
                      <span>{approval.requestedBy}</span>
                      <span>•</span>
                      <span>{approval.date}</span>
                    </div>
                  </div>

                </div>

                <div className="flex flex-wrap items-center gap-3">

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-medium ${getRiskStyle(approval.risk)}`}
                  >
                    {approval.risk} risk
                  </span>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                      approval.status === 'pending'
                        ? 'bg-amber-500/10 text-amber-400'
                        : approval.status === 'approved'
                          ? 'bg-emerald-500/10 text-emerald-400'
                          : 'bg-red-500/10 text-red-400'
                    }`}
                  >
                    {approval.status.charAt(0).toUpperCase() +
                      approval.status.slice(1)}
                  </span>

                  <button
                    onClick={() => setSelectedApproval(approval)}
                    className="flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 transition hover:bg-slate-800"
                  >
                    <Eye size={16} />
                    Review
                  </button>

                </div>

              </div>
            )
          })}

          {filteredApprovals.length === 0 && (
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
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4">

          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-950 p-6 shadow-2xl">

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

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500">Risk level</p>
                  <span
                    className={`mt-2 inline-block rounded-full px-3 py-1 text-xs ${getRiskStyle(selectedApproval.risk)}`}
                  >
                    {selectedApproval.risk}
                  </span>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Requested by</p>
                  <p className="mt-2 text-sm text-white">
                    {selectedApproval.requestedBy}
                  </p>
                </div>
              </div>

              {selectedApproval.risk === 'High' && (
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

              {selectedApproval.status === 'pending' ? (
                <div className="grid grid-cols-2 gap-3 pt-4">

                  <button
                    onClick={() =>
                      updateApproval(selectedApproval.id, 'rejected')
                    }
                    className="flex items-center justify-center gap-2 rounded-lg border border-red-500/30 px-4 py-3 text-sm font-semibold text-red-400 transition hover:bg-red-500/10"
                  >
                    <XCircle size={17} />
                    Reject
                  </button>

                  <button
                    onClick={() =>
                      updateApproval(selectedApproval.id, 'approved')
                    }
                    className="flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700"
                  >
                    <CheckCircle2 size={17} />
                    Approve
                  </button>

                </div>
              ) : (
                <div className="rounded-lg bg-slate-900 p-3 text-center text-sm text-slate-300">
                  This demonstration request has already been reviewed.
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
