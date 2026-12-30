import { PERMISSIONS, type Permission } from '../../../config/permissions'

export const TOOL_PERMISSIONS = {
  get_low_stock_products: PERMISSIONS.INVENTORY_VIEW,
  get_inventory_products: PERMISSIONS.INVENTORY_VIEW,
  search_customers: PERMISSIONS.CUSTOMERS_VIEW,
  get_recent_orders: PERMISSIONS.ORDERS_VIEW,
  get_sales_summary: PERMISSIONS.REPORTS_VIEW,
  get_business_intelligence: PERMISSIONS.ANALYTICS_VIEW,
  request_stock_adjustment: PERMISSIONS.INVENTORY_ADJUST_STOCK,
  request_order_status_change: PERMISSIONS.ORDERS_UPDATE_STATUS,
} as const satisfies Record<string, Permission>

export type BusinessToolName = keyof typeof TOOL_PERMISSIONS

const toolPermissionMap: Record<string, Permission> = TOOL_PERMISSIONS

export const getToolPermission = (
  toolName: string
): Permission | null => toolPermissionMap[toolName] ?? null
