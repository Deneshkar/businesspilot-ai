import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import type { Permission, Role } from '../config/permissions'
import { useAuth } from './AuthContext'
import {
  getBusinessAccess,
  type BusinessAccess,
} from '../services/authService'
import {
  FORBIDDEN_EVENT,
  getApiErrorMessage,
  type ForbiddenEventDetail,
} from '../services/api'

interface PermissionContextType {
  role: Role | null
  permissions: Permission[]
  businessId: string | null
  loading: boolean
  refreshing: boolean
  error: string | null
  forbiddenMessage: string | null
  hasPermission: (permission: Permission) => boolean
  hasAnyPermission: (permissions: Permission[]) => boolean
  hasAllPermissions: (permissions: Permission[]) => boolean
  hasRole: (...roles: Role[]) => boolean
  refreshPermissions: () => Promise<void>
  clearForbiddenMessage: () => void
}

const EMPTY_PERMISSIONS: Permission[] = []

const PermissionContext = createContext<PermissionContextType | undefined>(
  undefined
)

export const PermissionProvider = ({
  children,
}: {
  children: ReactNode
}) => {
  const { user, isAuthenticated } = useAuth()
  const userId = isAuthenticated ? user?.id ?? null : null

  const [access, setAccess] = useState<BusinessAccess | null>(null)
  const [errorState, setErrorState] = useState<{
    userId: string
    message: string
  } | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [forbiddenMessage, setForbiddenMessage] = useState<string | null>(null)
  const requestIdRef = useRef(0)

  const loadAccess = useCallback(
    async (blocking: boolean) => {
      if (!userId) return

      const requestId = ++requestIdRef.current

      if (blocking) {
        setErrorState(null)
      } else {
        setRefreshing(true)
      }

      try {
        const nextAccess = await getBusinessAccess()

        if (requestId !== requestIdRef.current) return

        setAccess(nextAccess)
        setErrorState(null)
      } catch (error) {
        if (requestId !== requestIdRef.current) return

        setAccess(null)
        setErrorState({
          userId,
          message: getApiErrorMessage(
            error,
            'Unable to load your permissions. Please try again.'
          ),
        })
      } finally {
        if (requestId === requestIdRef.current) {
          setRefreshing(false)
        }
      }
    },
    [userId]
  )

  useEffect(() => {
    requestIdRef.current += 1
    setAccess(null)
    setErrorState(null)
    setRefreshing(false)
    setForbiddenMessage(null)

    if (userId) {
      void loadAccess(true)
    }

    return () => {
      requestIdRef.current += 1
    }
  }, [userId, loadAccess])

  useEffect(() => {
    if (typeof window === 'undefined') return

    const handleForbidden = (event: Event) => {
      if (!userId) return

      const detail = (event as CustomEvent<ForbiddenEventDetail>).detail

      setForbiddenMessage(
        detail?.message || 'You do not have permission to perform this action.'
      )
      void loadAccess(false)
    }

    window.addEventListener(FORBIDDEN_EVENT, handleForbidden)

    return () => {
      window.removeEventListener(FORBIDDEN_EVENT, handleForbidden)
    }
  }, [userId, loadAccess])

  const currentAccess = access?.userId === userId ? access : null
  const error =
    errorState?.userId === userId ? errorState.message : null
  const loading = Boolean(userId) && !currentAccess && !error
  const permissions = currentAccess?.permissions ?? EMPTY_PERMISSIONS
  const role = currentAccess?.role ?? null
  const businessId = currentAccess?.businessId ?? null

  const hasPermission = useCallback(
    (permission: Permission) => permissions.includes(permission),
    [permissions]
  )

  const hasAnyPermission = useCallback(
    (requiredPermissions: Permission[]) =>
      requiredPermissions.some((permission) =>
        permissions.includes(permission)
      ),
    [permissions]
  )

  const hasAllPermissions = useCallback(
    (requiredPermissions: Permission[]) =>
      requiredPermissions.every((permission) =>
        permissions.includes(permission)
      ),
    [permissions]
  )

  const hasRole = useCallback(
    (...allowedRoles: Role[]) =>
      role !== null && allowedRoles.includes(role),
    [role]
  )

  const refreshPermissions = useCallback(
    () => loadAccess(false),
    [loadAccess]
  )

  const clearForbiddenMessage = useCallback(() => {
    setForbiddenMessage(null)
  }, [])

  const value = useMemo<PermissionContextType>(
    () => ({
      role,
      permissions,
      businessId,
      loading,
      refreshing,
      error,
      forbiddenMessage,
      hasPermission,
      hasAnyPermission,
      hasAllPermissions,
      hasRole,
      refreshPermissions,
      clearForbiddenMessage,
    }),
    [
      role,
      permissions,
      businessId,
      loading,
      refreshing,
      error,
      forbiddenMessage,
      hasPermission,
      hasAnyPermission,
      hasAllPermissions,
      hasRole,
      refreshPermissions,
      clearForbiddenMessage,
    ]
  )

  return (
    <PermissionContext.Provider value={value}>
      {children}
    </PermissionContext.Provider>
  )
}

export const usePermissions = () => {
  const context = useContext(PermissionContext)

  if (!context) {
    throw new Error(
      'usePermissions must be used inside PermissionProvider'
    )
  }

  return context
}
