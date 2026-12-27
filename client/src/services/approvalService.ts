
import api from './api'

export type ApprovalStatus =
  | 'pending'
  | 'approved'
  | 'processing'
  | 'executed'
  | 'rejected'
  | 'failed'
  | 'expired'

export type ApprovalRisk = 'low' | 'medium' | 'high'

export interface Approval {
  _id: string
  title: string
  description: string
  type: 'inventory_stock_adjustment' | 'order_status_change'
  requestedBy: {
    _id: string
    name: string
    email: string
  } | null
  reviewedBy?: {
    _id: string
    name: string
    email: string
  } | null
  risk: ApprovalRisk
  status: ApprovalStatus
  payload: Record<string, unknown>
  executionResult?: string | null
  createdAt: string
  reviewedAt?: string | null
  executedAt?: string | null
  expiresAt: string
}

export const getApprovals = async (): Promise<Approval[]> => {
  const response = await api.get('/approvals')
  return response.data.data
}

export const approveRequest = async (
  id: string
): Promise<Approval> => {
  const response = await api.patch(`/approvals/${id}/approve`)
  return response.data.data
}

export const rejectRequest = async (
  id: string
): Promise<Approval> => {
  const response = await api.patch(`/approvals/${id}/reject`)
  return response.data.data
}
