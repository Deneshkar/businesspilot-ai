
import {
  BarChart3,
  ChartNoAxesCombined,
  Bot,
  BrainCircuit,
  ClipboardCheck,
  LayoutDashboard,
  Package,
  Settings,
  ShoppingCart,
  UserCog,
  Users,
  type LucideIcon,
} from 'lucide-react'

import {
  PERMISSIONS,
  type Permission,
} from './permissions'

export interface NavigationItem {
  name: string
  path: string
  icon: LucideIcon
  permission?: Permission
}

export const primaryNavigation: NavigationItem[] = [
  {
    name: 'Dashboard',
    path: '/dashboard',
    icon: LayoutDashboard,
    permission: PERMISSIONS.DASHBOARD_VIEW,
  },
  {
    name: 'AI Assistant',
    path: '/assistant',
    icon: Bot,
  },
  {
    name: 'AI Operations',
    path: '/ai-operations',
    icon: BrainCircuit,
    permission: PERMISSIONS.DASHBOARD_VIEW,
  },
  {
    name: 'Inventory',
    path: '/inventory',
    icon: Package,
    permission: PERMISSIONS.INVENTORY_VIEW,
  },
  {
    name: 'Approvals',
    path: '/approvals',
    icon: ClipboardCheck,
    permission: PERMISSIONS.APPROVALS_VIEW,
  },
  {
    name: 'Orders',
    path: '/orders',
    icon: ShoppingCart,
    permission: PERMISSIONS.ORDERS_VIEW,
  },
  {
    name: 'Customers',
    path: '/customers',
    icon: Users,
    permission: PERMISSIONS.CUSTOMERS_VIEW,
  },
  {
    name: 'Employees',
    path: '/employees',
    icon: UserCog,
    permission: PERMISSIONS.EMPLOYEES_VIEW,
  },
  {
    name: 'Reports',
    path: '/reports',
    icon: BarChart3,
    permission: PERMISSIONS.REPORTS_VIEW,
  },
  {
    name: 'Business Intelligence',
    path: '/business-intelligence',
    icon: ChartNoAxesCombined,
    permission: PERMISSIONS.ANALYTICS_VIEW,
  },
]

export const settingsNavigation: NavigationItem = {
  name: 'Settings',
  path: '/settings',
  icon: Settings,
  permission: PERMISSIONS.SETTINGS_VIEW,
}

const homeCandidates: Array<{
  path: string
  permission: Permission
}> = [
  { path: '/dashboard', permission: PERMISSIONS.DASHBOARD_VIEW },
  { path: '/inventory', permission: PERMISSIONS.INVENTORY_VIEW },
  { path: '/customers', permission: PERMISSIONS.CUSTOMERS_VIEW },
  { path: '/orders', permission: PERMISSIONS.ORDERS_VIEW },
  { path: '/reports', permission: PERMISSIONS.REPORTS_VIEW },
  { path: '/approvals', permission: PERMISSIONS.APPROVALS_VIEW },
  { path: '/employees', permission: PERMISSIONS.EMPLOYEES_VIEW },
  { path: '/settings', permission: PERMISSIONS.SETTINGS_VIEW },
]

export const getHomePath = (permissions: Permission[]) => {
  const candidate = homeCandidates.find((item) =>
    permissions.includes(item.permission)
  )

  return candidate?.path ?? '/assistant'
}
