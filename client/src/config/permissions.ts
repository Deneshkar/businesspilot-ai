export const ROLES = [
  'owner',
  'admin',
  'manager',
  'inventory_staff',
  'cashier',
] as const

export type Role = (typeof ROLES)[number]

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'Business Owner',
  admin: 'Administrator',
  manager: 'Manager',
  inventory_staff: 'Inventory Staff',
  cashier: 'Cashier',
}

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

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS]

export const ALL_PERMISSIONS = Object.values(PERMISSIONS) as Permission[]

export type EmployeeRole = Exclude<Role, 'owner'>

export const EMPLOYEE_ROLES: EmployeeRole[] = [
  'admin',
  'manager',
  'inventory_staff',
  'cashier',
]

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  owner: ALL_PERMISSIONS,

  admin: ALL_PERMISSIONS.filter(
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

export const PERMISSION_LABELS: Record<Permission, string> = {
  [PERMISSIONS.DASHBOARD_VIEW]: 'View dashboard',

  [PERMISSIONS.INVENTORY_VIEW]: 'View inventory',
  [PERMISSIONS.INVENTORY_CREATE]: 'Create products',
  [PERMISSIONS.INVENTORY_UPDATE]: 'Update products',
  [PERMISSIONS.INVENTORY_DELETE]: 'Delete products',
  [PERMISSIONS.INVENTORY_ADJUST_STOCK]: 'Adjust stock',

  [PERMISSIONS.CUSTOMERS_VIEW]: 'View customers',
  [PERMISSIONS.CUSTOMERS_CREATE]: 'Create customers',
  [PERMISSIONS.CUSTOMERS_UPDATE]: 'Update customers',
  [PERMISSIONS.CUSTOMERS_DELETE]: 'Delete customers',

  [PERMISSIONS.ORDERS_VIEW]: 'View orders',
  [PERMISSIONS.ORDERS_CREATE]: 'Create orders',
  [PERMISSIONS.ORDERS_UPDATE_STATUS]: 'Update order status',
  [PERMISSIONS.ORDERS_CANCEL]: 'Cancel orders',

  [PERMISSIONS.PAYMENTS_VIEW]: 'View payments',
  [PERMISSIONS.PAYMENTS_RECORD]: 'Record payments',
  [PERMISSIONS.PAYMENTS_REFUND]: 'Refund payments',

  [PERMISSIONS.REPORTS_VIEW]: 'View reports',

  [PERMISSIONS.ANALYTICS_VIEW]: 'View business analytics',
  [PERMISSIONS.FORECAST_VIEW]: 'View demand forecasts',
  [PERMISSIONS.CUSTOMER_INSIGHTS_VIEW]: 'View customer insights',
  [PERMISSIONS.RECOMMENDATIONS_VIEW]: 'View AI recommendations',
  [PERMISSIONS.RECOMMENDATIONS_MANAGE]: 'Review AI recommendations',
  [PERMISSIONS.ANOMALIES_VIEW]: 'View business anomalies',
  [PERMISSIONS.ANOMALIES_MANAGE]: 'Manage business anomalies',

  [PERMISSIONS.APPROVALS_VIEW]: 'View approvals',
  [PERMISSIONS.APPROVALS_APPROVE]: 'Approve requests',
  [PERMISSIONS.APPROVALS_REJECT]: 'Reject requests',

  [PERMISSIONS.EMPLOYEES_VIEW]: 'View employees',
  [PERMISSIONS.EMPLOYEES_INVITE]: 'Add employees',
  [PERMISSIONS.EMPLOYEES_UPDATE_ROLE]: 'Edit roles and details',
  [PERMISSIONS.EMPLOYEES_SUSPEND]: 'Activate or deactivate employees',
  [PERMISSIONS.EMPLOYEES_MANAGE_PERMISSIONS]: 'Manage permissions',

  [PERMISSIONS.SETTINGS_VIEW]: 'View settings',
  [PERMISSIONS.SETTINGS_UPDATE]: 'Update settings',
}

export interface PermissionGroup {
  title: string
  permissions: Permission[]
}

export const PERMISSION_GROUPS: PermissionGroup[] = [
  {
    title: 'Dashboard',
    permissions: [PERMISSIONS.DASHBOARD_VIEW],
  },
  {
    title: 'Inventory',
    permissions: [
      PERMISSIONS.INVENTORY_VIEW,
      PERMISSIONS.INVENTORY_CREATE,
      PERMISSIONS.INVENTORY_UPDATE,
      PERMISSIONS.INVENTORY_DELETE,
      PERMISSIONS.INVENTORY_ADJUST_STOCK,
    ],
  },
  {
    title: 'Customers',
    permissions: [
      PERMISSIONS.CUSTOMERS_VIEW,
      PERMISSIONS.CUSTOMERS_CREATE,
      PERMISSIONS.CUSTOMERS_UPDATE,
      PERMISSIONS.CUSTOMERS_DELETE,
    ],
  },
  {
    title: 'Orders',
    permissions: [
      PERMISSIONS.ORDERS_VIEW,
      PERMISSIONS.ORDERS_CREATE,
      PERMISSIONS.ORDERS_UPDATE_STATUS,
      PERMISSIONS.ORDERS_CANCEL,
    ],
  },
  {
    title: 'Payments',
    permissions: [
      PERMISSIONS.PAYMENTS_VIEW,
      PERMISSIONS.PAYMENTS_RECORD,
      PERMISSIONS.PAYMENTS_REFUND,
    ],
  },
  {
    title: 'Reports',
    permissions: [PERMISSIONS.REPORTS_VIEW],
  },
  {
    title: 'Business Intelligence',
    permissions: [
      PERMISSIONS.ANALYTICS_VIEW,
      PERMISSIONS.FORECAST_VIEW,
      PERMISSIONS.CUSTOMER_INSIGHTS_VIEW,
      PERMISSIONS.RECOMMENDATIONS_VIEW,
      PERMISSIONS.RECOMMENDATIONS_MANAGE,
      PERMISSIONS.ANOMALIES_VIEW,
      PERMISSIONS.ANOMALIES_MANAGE,
    ],
  },
  {
    title: 'Approvals',
    permissions: [
      PERMISSIONS.APPROVALS_VIEW,
      PERMISSIONS.APPROVALS_APPROVE,
      PERMISSIONS.APPROVALS_REJECT,
    ],
  },
  {
    title: 'Employees',
    permissions: [
      PERMISSIONS.EMPLOYEES_VIEW,
      PERMISSIONS.EMPLOYEES_INVITE,
      PERMISSIONS.EMPLOYEES_UPDATE_ROLE,
      PERMISSIONS.EMPLOYEES_SUSPEND,
      PERMISSIONS.EMPLOYEES_MANAGE_PERMISSIONS,
    ],
  },
  {
    title: 'Settings',
    permissions: [
      PERMISSIONS.SETTINGS_VIEW,
      PERMISSIONS.SETTINGS_UPDATE,
    ],
  },
]
