import {
  PERMISSIONS,
  ROLE_PERMISSIONS,
  type Permission,
  type Role,
} from '../config/permissions'

export interface PermissionOverrides {
  granted?: readonly string[] | null
  revoked?: readonly string[] | null
}

const ALL_PERMISSIONS = Object.values(PERMISSIONS)
const PERMISSION_SET = new Set<string>(ALL_PERMISSIONS)
const APPROVAL_REVIEWER_ROLES: readonly Role[] = ['owner', 'admin']

const isPermission = (value: string): value is Permission =>
  PERMISSION_SET.has(value)

export const isApprovalReviewerRole = (role: Role): boolean =>
  APPROVAL_REVIEWER_ROLES.includes(role)

export const resolvePermissions = (
  role: Role,
  overrides?: PermissionOverrides | null
): Permission[] => {
  // The Owner always has full access regardless of stored overrides.
  if (role === 'owner') {
    return [...ALL_PERMISSIONS]
  }

  const defaultPermissions = ROLE_PERMISSIONS[role]

  if (!defaultPermissions) {
    return []
  }

  const permissions = new Set<Permission>(defaultPermissions)

  for (const permission of overrides?.granted ?? []) {
    if (isPermission(permission)) {
      permissions.add(permission)
    }
  }

  for (const permission of overrides?.revoked ?? []) {
    if (isPermission(permission)) {
      permissions.delete(permission)
    }
  }

  // Only the Owner may configure employee permissions.
  permissions.delete(PERMISSIONS.EMPLOYEES_MANAGE_PERMISSIONS)

  // Only Owners and Admins may ever hold approval decision permissions.
  if (!isApprovalReviewerRole(role)) {
    permissions.delete(PERMISSIONS.APPROVALS_APPROVE)
    permissions.delete(PERMISSIONS.APPROVALS_REJECT)
  }

  return [...permissions]
}

export const hasPermission = (
  role: Role,
  overrides: PermissionOverrides | null | undefined,
  permission: Permission
): boolean =>
  resolvePermissions(role, overrides).includes(permission)
