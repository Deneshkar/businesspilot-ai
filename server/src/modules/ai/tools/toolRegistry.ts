import type { Permission } from '../../../config/permissions'
import { TOOL_PERMISSIONS, type BusinessToolName } from './toolPermissions'

export type AgentCapability =
  | 'inventory'
  | 'sales'
  | 'orders'
  | 'finance'
  | 'operations'

export type ToolKind = 'read' | 'prepare_approval'

export type ActionRisk = 'low' | 'medium' | 'high'

export type ToolExecutionPolicy =
  | 'execute_if_authorized'
  | 'prepare_approval'

export interface ToolMetadata {
  name: BusinessToolName
  capability: AgentCapability
  kind: ToolKind
  risk: ActionRisk
  policy: ToolExecutionPolicy
  requiredPermission: Permission
  readOnly: boolean
}

export const TOOL_METADATA: Record<BusinessToolName, ToolMetadata> = {
  get_low_stock_products: {
    name: 'get_low_stock_products',
    capability: 'inventory',
    kind: 'read',
    risk: 'low',
    policy: 'execute_if_authorized',
    requiredPermission: TOOL_PERMISSIONS.get_low_stock_products,
    readOnly: true,
  },
  get_inventory_products: {
    name: 'get_inventory_products',
    capability: 'inventory',
    kind: 'read',
    risk: 'low',
    policy: 'execute_if_authorized',
    requiredPermission: TOOL_PERMISSIONS.get_inventory_products,
    readOnly: true,
  },
  search_customers: {
    name: 'search_customers',
    capability: 'operations',
    kind: 'read',
    risk: 'low',
    policy: 'execute_if_authorized',
    requiredPermission: TOOL_PERMISSIONS.search_customers,
    readOnly: true,
  },
  get_recent_orders: {
    name: 'get_recent_orders',
    capability: 'orders',
    kind: 'read',
    risk: 'low',
    policy: 'execute_if_authorized',
    requiredPermission: TOOL_PERMISSIONS.get_recent_orders,
    readOnly: true,
  },
  get_sales_summary: {
    name: 'get_sales_summary',
    capability: 'sales',
    kind: 'read',
    risk: 'low',
    policy: 'execute_if_authorized',
    requiredPermission: TOOL_PERMISSIONS.get_sales_summary,
    readOnly: true,
  },
  get_business_intelligence: {
    name: 'get_business_intelligence',
    capability: 'finance',
    kind: 'read',
    risk: 'low',
    policy: 'execute_if_authorized',
    requiredPermission: TOOL_PERMISSIONS.get_business_intelligence,
    readOnly: true,
  },
  request_stock_adjustment: {
    name: 'request_stock_adjustment',
    capability: 'inventory',
    kind: 'prepare_approval',
    risk: 'medium',
    policy: 'prepare_approval',
    requiredPermission: TOOL_PERMISSIONS.request_stock_adjustment,
    readOnly: false,
  },
  request_order_status_change: {
    name: 'request_order_status_change',
    capability: 'orders',
    kind: 'prepare_approval',
    risk: 'medium',
    policy: 'prepare_approval',
    requiredPermission: TOOL_PERMISSIONS.request_order_status_change,
    readOnly: false,
  },
}

export const getToolMetadata = (
  toolName: string
): ToolMetadata | null =>
  (TOOL_METADATA as Record<string, ToolMetadata>)[toolName] ?? null

export const CAPABILITY_LABELS: Record<AgentCapability, string> = {
  inventory: 'Inventory Agent',
  sales: 'Sales Agent',
  orders: 'Order Management Agent',
  finance: 'Financial Analysis Agent',
  operations: 'Business Operations Agent',
}

export const CAPABILITY_TOOL_GROUPS: Record<
  AgentCapability,
  BusinessToolName[]
> = {
  inventory: [
    'get_low_stock_products',
    'get_inventory_products',
    'request_stock_adjustment',
  ],
  sales: ['get_sales_summary'],
  orders: ['get_recent_orders', 'request_order_status_change'],
  finance: ['get_sales_summary', 'get_business_intelligence'],
  operations: ['search_customers', 'request_stock_adjustment'],
}
