import type { ReactNode } from 'react'

import type { Permission, Role } from '../config/permissions'
import { usePermissions } from '../context/PermissionContext'

interface PermissionGuardProps {
  permission?: Permission
  anyPermissions?: Permission[]
  allPermissions?: Permission[]
  roles?: Role[]
  fallback?: ReactNode
  children: ReactNode
}

function PermissionGuard({
  permission,
  anyPermissions,
  allPermissions,
  roles,
  fallback = null,
  children,
}: PermissionGuardProps) {
  const {
    loading,
    error,
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
    hasRole,
  } = usePermissions()

  if (loading || error) {
    return <>{fallback}</>
  }

  if (roles && roles.length > 0 && !hasRole(...roles)) {
    return <>{fallback}</>
  }

  if (permission && !hasPermission(permission)) {
    return <>{fallback}</>
  }

  if (anyPermissions && !hasAnyPermission(anyPermissions)) {
    return <>{fallback}</>
  }

  if (allPermissions && !hasAllPermissions(allPermissions)) {
    return <>{fallback}</>
  }

  return <>{children}</>
}

export default PermissionGuard
