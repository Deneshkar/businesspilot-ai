export const ROLES = [
  'owner',
  'admin',
  'manager',
  'inventory_staff',
  'cashier',
] as const

export type Role = (typeof ROLES)[number]

export const PERMISSIONS = {
  DASHBOARD_VIEW: 'dashboard.view',

  INVENTORY_VIEW: 'inventory.view',
  INVENTORY_CREATE: 'inventory.create',
  INVENTORY_UPDATE: 'inventory.update',
  INVENTORY_DELETE: 'inventory.delete',
  INVENTORY_ADJUST_STOCK: 'inventory.adjust_stock',

  CUSTOMERS_VIEW: 'customers.view',
  CUSTOMERS_CREATE: 'customers.create',
  CUSTOMERS_UPDATE: 'customers.update',
  CUSTOMERS_DELETE: 'customers.delete',

  ORDERS_VIEW: 'orders.view',
  ORDERS_CREATE: 'orders.create',
  ORDERS_UPDATE_STATUS: 'orders.update_status',
  ORDERS_CANCEL: 'orders.cancel',

  PAYMENTS_VIEW: 'payments.view',
  PAYMENTS_RECORD: 'payments.record',
  PAYMENTS_REFUND: 'payments.refund',

  REPORTS_VIEW: 'reports.view',

  ANALYTICS_VIEW: 'analytics.view',
  FORECAST_VIEW: 'forecasts.view',
  CUSTOMER_INSIGHTS_VIEW: 'customer_insights.view',
  RECOMMENDATIONS_VIEW: 'recommendations.view',
  RECOMMENDATIONS_MANAGE: 'recommendations.manage',
  ANOMALIES_VIEW: 'anomalies.view',
  ANOMALIES_MANAGE: 'anomalies.manage',

  APPROVALS_VIEW: 'approvals.view',
  APPROVALS_APPROVE: 'approvals.approve',
  APPROVALS_REJECT: 'approvals.reject',

  EMPLOYEES_VIEW: 'employees.view',
  EMPLOYEES_INVITE: 'employees.invite',
  EMPLOYEES_UPDATE_ROLE: 'employees.update_role',
  EMPLOYEES_SUSPEND: 'employees.suspend',
  EMPLOYEES_MANAGE_PERMISSIONS: 'employees.manage_permissions',

  SETTINGS_VIEW: 'settings.view',
  SETTINGS_UPDATE: 'settings.update',
} as const

export type Permission =
  (typeof PERMISSIONS)[keyof typeof PERMISSIONS]

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  owner: Object.values(PERMISSIONS),

  admin: Object.values(PERMISSIONS).filter(
    (permission) =>
      permission !== PERMISSIONS.EMPLOYEES_MANAGE_PERMISSIONS
  ),

  manager: [
    PERMISSIONS.DASHBOARD_VIEW,
    PERMISSIONS.INVENTORY_VIEW,
    PERMISSIONS.INVENTORY_CREATE,
    PERMISSIONS.INVENTORY_UPDATE,
    PERMISSIONS.INVENTORY_ADJUST_STOCK,
    PERMISSIONS.CUSTOMERS_VIEW,
    PERMISSIONS.CUSTOMERS_CREATE,
    PERMISSIONS.CUSTOMERS_UPDATE,
    PERMISSIONS.ORDERS_VIEW,
    PERMISSIONS.ORDERS_CREATE,
    PERMISSIONS.ORDERS_UPDATE_STATUS,
    PERMISSIONS.ORDERS_CANCEL,
    PERMISSIONS.PAYMENTS_VIEW,
    PERMISSIONS.PAYMENTS_RECORD,
    PERMISSIONS.REPORTS_VIEW,
    PERMISSIONS.ANALYTICS_VIEW,
    PERMISSIONS.FORECAST_VIEW,
    PERMISSIONS.CUSTOMER_INSIGHTS_VIEW,
    PERMISSIONS.RECOMMENDATIONS_VIEW,
    PERMISSIONS.RECOMMENDATIONS_MANAGE,
    PERMISSIONS.ANOMALIES_VIEW,
    PERMISSIONS.ANOMALIES_MANAGE,
    PERMISSIONS.APPROVALS_VIEW,
    PERMISSIONS.SETTINGS_VIEW,
  ],

  inventory_staff: [
    PERMISSIONS.DASHBOARD_VIEW,
    PERMISSIONS.INVENTORY_VIEW,
    PERMISSIONS.INVENTORY_CREATE,
    PERMISSIONS.INVENTORY_UPDATE,
    PERMISSIONS.INVENTORY_ADJUST_STOCK,
  ],

  cashier: [
    PERMISSIONS.DASHBOARD_VIEW,
    PERMISSIONS.CUSTOMERS_VIEW,
    PERMISSIONS.CUSTOMERS_CREATE,
    PERMISSIONS.CUSTOMERS_UPDATE,
    PERMISSIONS.ORDERS_VIEW,
    PERMISSIONS.ORDERS_CREATE,
    PERMISSIONS.PAYMENTS_VIEW,
    PERMISSIONS.PAYMENTS_RECORD,
  ],
}
