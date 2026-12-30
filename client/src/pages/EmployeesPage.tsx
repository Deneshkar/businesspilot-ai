import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  Check,
  Crown,
  KeyRound,
  Lock,
  Mail,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  X,
} from 'lucide-react'

import { useAuth } from '../context/AuthContext'
import { usePermissions } from '../context/PermissionContext'
import PermissionGuard from '../components/PermissionGuard'
import { getApiErrorMessage } from '../services/api'
import {
  ALL_PERMISSIONS,
  EMPLOYEE_ROLES,
  PERMISSION_GROUPS,
  PERMISSION_LABELS,
  PERMISSIONS,
  ROLE_LABELS,
  ROLE_PERMISSIONS,
  ROLES,
  type Permission,
  type Role,
} from '../config/permissions'
import {
  createEmployee,
  getEmployees,
  updateEmployee,
  updateEmployeePermissions,
  updateEmployeeStatus,
  type CreateEmployeeData,
  type Employee,
  type EmployeeRole,
  type EmployeeStatus,
  type UpdateEmployeeData,
} from '../services/employeeService'

type StatusFilter = 'all' | EmployeeStatus
type RoleFilter = 'all' | Role

interface EmployeeFormState {
  name: string
  email: string
  password: string
  role: EmployeeRole
  status: 'active' | 'invited'
}

const emptyForm: EmployeeFormState = {
  name: '',
  email: '',
  password: '',
  role: 'cashier',
  status: 'active',
}

const ROLE_DESCRIPTIONS: Record<EmployeeRole, string> = {
  admin: 'Manage day-to-day operations, people, and settings.',
  manager: 'Handle inventory, customers, orders, and reports.',
  inventory_staff: 'Maintain products, stock levels, and catalog data.',
  cashier: 'Process customers, orders, and payments.',
}

const ROLE_STYLES: Record<Role, string> = {
  owner: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  admin: 'border-violet-500/30 bg-violet-500/10 text-violet-300',
  manager: 'border-blue-500/30 bg-blue-500/10 text-blue-300',
  inventory_staff: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300',
  cashier: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
}

const STATUS_STYLES: Record<EmployeeStatus, string> = {
  active: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  invited: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  suspended: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
}

const STATUS_LABELS: Record<EmployeeStatus, string> = {
  active: 'Active',
  invited: 'Invited',
  suspended: 'Suspended',
}

const getInitials = (name: string) => {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return initials || '?'
}

const buildPermissionOverrides = (
  employee: Employee,
  selectedPermissions: Permission[]
) => {
  const roleDefaults = ROLE_PERMISSIONS[employee.role]

  return {
    granted: selectedPermissions.filter(
      (permission) => !roleDefaults.includes(permission)
    ),
    revoked: roleDefaults.filter(
      (permission) => !selectedPermissions.includes(permission)
    ),
  }
}

const getRestrictionNote = (permission: Permission, role: Role) => {
  if (permission === PERMISSIONS.EMPLOYEES_MANAGE_PERMISSIONS) {
    return 'Only the Business Owner can hold this permission.'
  }

  if (
    role !== 'admin' &&
    (permission === PERMISSIONS.APPROVALS_APPROVE ||
      permission === PERMISSIONS.APPROVALS_REJECT)
  ) {
    return 'Only Admins and the Business Owner can hold this permission.'
  }

  if (permission === PERMISSIONS.PAYMENTS_REFUND) {
    return 'Refund actions are not yet available in the app.'
  }

  return null
}

function EmployeesPage() {
  const { user } = useAuth()
  const {
    hasPermission,
    hasRole,
    refreshPermissions,
  } = usePermissions()

  const [employees, setEmployees] = useState<Employee[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all')

  const [formOpen, setFormOpen] = useState(false)
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(
    null
  )
  const [form, setForm] = useState<EmployeeFormState>(emptyForm)
  const [formError, setFormError] = useState('')
  const [formSaving, setFormSaving] = useState(false)

  const [permissionEmployee, setPermissionEmployee] =
    useState<Employee | null>(null)
  const [selectedPermissions, setSelectedPermissions] = useState<
    Permission[]
  >([])
  const [permissionError, setPermissionError] = useState('')
  const [permissionSaving, setPermissionSaving] = useState(false)
  const [statusTarget, setStatusTarget] = useState<Employee | null>(null)
  const [statusError, setStatusError] = useState('')
  const [statusSaving, setStatusSaving] = useState(false)

  const canInvite = hasPermission(PERMISSIONS.EMPLOYEES_INVITE)
  const canUpdateRole = hasPermission(
    PERMISSIONS.EMPLOYEES_UPDATE_ROLE
  )
  const canSuspend = hasPermission(PERMISSIONS.EMPLOYEES_SUSPEND)
  const canManagePermissions =
    hasRole('owner') &&
    hasPermission(PERMISSIONS.EMPLOYEES_MANAGE_PERMISSIONS)

  const isCurrentUser = (employee: Employee) =>
    employee.userId === user?.id

  const permissionsEditable = permissionEmployee
    ? canManagePermissions &&
      !permissionEmployee.isOwner &&
      !isCurrentUser(permissionEmployee)
    : false

  const pendingOverrides = permissionEmployee
    ? buildPermissionOverrides(permissionEmployee, selectedPermissions)
    : { granted: [], revoked: [] }

  const loadEmployees = async () => {
    try {
      setLoading(true)
      setError('')

      const data = await getEmployees()
      setEmployees(data)
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(
          err,
          'Unable to load employees. Please try again.'
        )
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadEmployees()
  }, [])

  const showMessage = (message: string) => {
    setSuccess(message)
    setError('')
    window.setTimeout(() => setSuccess(''), 3000)
  }

  const filteredEmployees = useMemo(() => {
    const query = search.toLowerCase().trim()

    return employees.filter((employee) => {
      const matchesSearch =
        !query ||
        employee.name.toLowerCase().includes(query) ||
        employee.email.toLowerCase().includes(query) ||
        ROLE_LABELS[employee.role].toLowerCase().includes(query) ||
        employee._id.toLowerCase().includes(query)

      const matchesStatus =
        statusFilter === 'all' || employee.status === statusFilter

      const matchesRole =
        roleFilter === 'all' || employee.role === roleFilter

      return matchesSearch && matchesStatus && matchesRole
    })
  }, [employees, roleFilter, search, statusFilter])

  const hasActiveFilters =
    search.trim() !== '' ||
    statusFilter !== 'all' ||
    roleFilter !== 'all'

  const statistics = [
    {
      title: 'Total Employees',
      value: employees.length,
      icon: Users,
      color: 'text-violet-400',
      bg: 'bg-violet-500/10',
    },
    {
      title: 'Active',
      value: employees.filter(
        (employee) => employee.status === 'active'
      ).length,
      icon: UserCheck,
      color: 'text-emerald-400',
      bg: 'bg-emerald-500/10',
    },
    {
      title: 'Pending Invites',
      value: employees.filter(
        (employee) => employee.status === 'invited'
      ).length,
      icon: Mail,
      color: 'text-amber-400',
      bg: 'bg-amber-500/10',
    },
    {
      title: 'Suspended',
      value: employees.filter(
        (employee) => employee.status === 'suspended'
      ).length,
      icon: UserX,
      color: 'text-rose-400',
      bg: 'bg-rose-500/10',
    },
  ]

  const formatDate = (date: string | null) => {
    if (!date) return '—'

    return new Date(date).toLocaleDateString('en-LK', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  }

  const openAddForm = () => {
    setEditingEmployee(null)
    setForm(emptyForm)
    setFormError('')
    setFormOpen(true)
  }

  const openEditForm = (employee: Employee) => {
    if (employee.isOwner) return

    setEditingEmployee(employee)
    setForm({
      name: employee.name,
      email: employee.email,
      password: '',
      role: employee.role === 'owner' ? 'admin' : employee.role,
      status: 'active',
    })
    setFormError('')
    setFormOpen(true)
  }

  const closeForm = () => {
    if (formSaving) return

    setFormOpen(false)
    setEditingEmployee(null)
    setFormError('')
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const cleanedName = form.name.trim()
    const cleanedEmail = form.email.trim().toLowerCase()

    if (!cleanedName) {
      setFormError('Full name is required.')
      return
    }

    if (!cleanedEmail) {
      setFormError('Email address is required.')
      return
    }

    if (!editingEmployee && form.password && form.password.length < 8) {
      setFormError('Password must be at least 8 characters.')
      return
    }

    try {
      setFormSaving(true)
      setFormError('')

      if (editingEmployee) {
        const payload: UpdateEmployeeData = {
          name: cleanedName,
          email: cleanedEmail,
        }

        if (
          !editingEmployee.isOwner &&
          !isCurrentUser(editingEmployee) &&
          form.role !== editingEmployee.role
        ) {
          payload.role = form.role
        }

        await updateEmployee(editingEmployee._id, payload)
        showMessage('Employee updated successfully.')
      } else {
        const payload: CreateEmployeeData = {
          name: cleanedName,
          email: cleanedEmail,
          role: form.role,
          status: form.status,
          ...(form.password ? { password: form.password } : {}),
        }

        await createEmployee(payload)
        showMessage(
          form.status === 'invited'
            ? 'Employee invitation created successfully.'
            : 'Employee created successfully.'
        )
      }

      setFormOpen(false)
      setEditingEmployee(null)
      setForm(emptyForm)

      await loadEmployees()
    } catch (err: unknown) {
      setFormError(
        getApiErrorMessage(
          err,
          'Unable to save employee. Please check the information.'
        )
      )
    } finally {
      setFormSaving(false)
    }
  }

  const openPermissions = (employee: Employee) => {
    setPermissionEmployee(employee)
    setSelectedPermissions([...employee.permissions])
    setPermissionError('')
  }

  const closePermissions = () => {
    if (permissionSaving) return

    setPermissionEmployee(null)
    setPermissionError('')
  }

  const togglePermission = (permission: Permission) => {
    setSelectedPermissions((current) =>
      current.includes(permission)
        ? current.filter((item) => item !== permission)
        : [...current, permission]
    )
  }

  const resetPermissionsToRoleDefaults = () => {
    if (!permissionEmployee) return

    setSelectedPermissions([
      ...ROLE_PERMISSIONS[permissionEmployee.role],
    ])
    setPermissionError('')
  }

  const handleSavePermissions = async () => {
    if (!permissionEmployee || !permissionsEditable) return

    try {
      setPermissionSaving(true)
      setPermissionError('')

      const overrides = buildPermissionOverrides(
        permissionEmployee,
        selectedPermissions
      )

      await updateEmployeePermissions(
        permissionEmployee._id,
        overrides
      )

      showMessage('Employee permissions updated successfully.')
      setPermissionEmployee(null)

      await loadEmployees()
      await refreshPermissions()
    } catch (err: unknown) {
      setPermissionError(
        getApiErrorMessage(
          err,
          'Unable to update employee permissions.'
        )
      )
    } finally {
      setPermissionSaving(false)
    }
  }

  const openStatusConfirm = (employee: Employee) => {
    setStatusTarget(employee)
    setStatusError('')
  }

  const closeStatusConfirm = () => {
    if (statusSaving) return

    setStatusTarget(null)
    setStatusError('')
  }

  const handleStatusChange = async () => {
    if (!statusTarget) return

    const nextStatus =
      statusTarget.status === 'active' ? 'suspended' : 'active'

    try {
      setStatusSaving(true)
      setStatusError('')

      await updateEmployeeStatus(statusTarget._id, nextStatus)

      setStatusTarget(null)
      showMessage(
        nextStatus === 'active'
          ? 'Employee activated successfully.'
          : 'Employee deactivated successfully.'
      )

      await loadEmployees()
    } catch (err: unknown) {
      setStatusError(
        getApiErrorMessage(
          err,
          'Unable to update employee status.'
        )
      )
    } finally {
      setStatusSaving(false)
    }
  }

  return (
    <div className="space-y-7">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            Employee Management
          </h1>

          <p className="mt-2 text-sm text-slate-400">
            Manage your team, assign roles, and control access to your
            business.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void loadEmployees()}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2.5 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw
              size={17}
              className={loading ? 'animate-spin' : ''}
            />
            Refresh
          </button>

          <PermissionGuard permission={PERMISSIONS.EMPLOYEES_INVITE}>
            <button
              type="button"
              onClick={openAddForm}
              className="flex items-center justify-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
            >
              <UserPlus size={18} />
              Add Employee
            </button>
          </PermissionGuard>
        </div>
      </section>

      {error && (
        <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-400">
          {success}
        </div>
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statistics.map((stat) => {
          const Icon = stat.icon

          return (
            <div
              key={stat.title}
              className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-slate-400">{stat.title}</p>
                  <p className="mt-2 text-3xl font-bold text-white">
                    {stat.value}
                  </p>
                </div>

                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl ${stat.bg} ${stat.color}`}
                >
                  <Icon size={22} />
                </div>
              </div>
            </div>
          )
        })}
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
        <div className="flex flex-col gap-3 border-b border-slate-800 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-md">
            <Search
              size={17}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name, email, role, or ID..."
              className="w-full rounded-lg border border-slate-800 bg-slate-950/60 py-2.5 pl-10 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value as StatusFilter)
              }
              aria-label="Filter by status"
              className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2.5 text-sm text-slate-300 focus:border-violet-500 focus:outline-none"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="invited">Invited</option>
              <option value="suspended">Suspended</option>
            </select>

            <select
              value={roleFilter}
              onChange={(event) =>
                setRoleFilter(event.target.value as RoleFilter)
              }
              aria-label="Filter by role"
              className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2.5 text-sm text-slate-300 focus:border-violet-500 focus:outline-none"
            >
              <option value="all">All roles</option>
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABELS[role]}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setStatusFilter('all')
                  setRoleFilter('all')
                }}
                className="rounded-lg border border-slate-700 px-3 py-2.5 text-sm text-slate-300 hover:bg-slate-800"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="flex min-h-72 items-center justify-center p-8 text-sm text-slate-400">
            Loading employees...
          </div>
        ) : filteredEmployees.length === 0 ? (
          <div className="flex min-h-72 flex-col items-center justify-center gap-3 p-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-800 text-slate-400">
              <Users size={22} />
            </div>
            <div>
              <p className="font-medium text-white">
                {employees.length === 0
                  ? 'No employees yet'
                  : 'No employees match your filters'}
              </p>
              <p className="mt-1 text-sm text-slate-400">
                {employees.length === 0
                  ? 'Add your first team member to get started.'
                  : 'Try adjusting your search or filter settings.'}
              </p>
            </div>
            {employees.length === 0 && canInvite && (
              <button
                type="button"
                onClick={openAddForm}
                className="mt-2 flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
              >
                <UserPlus size={17} />
                Add Employee
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-left">
              <thead className="border-b border-slate-800 bg-slate-950/40 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Employee</th>
                  <th className="px-5 py-3 font-medium">Role</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Permissions</th>
                  <th className="px-5 py-3 font-medium">Joined</th>
                  <th className="px-5 py-3 text-right font-medium">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-800">
                {filteredEmployees.map((employee) => {
                  const employeeIsSelf = isCurrentUser(employee)
                  const canEdit = canUpdateRole && !employee.isOwner
                  const canChangeStatus =
                    canSuspend &&
                    !employee.isOwner &&
                    !employeeIsSelf
                  const canEditPermissions =
                    canManagePermissions &&
                    !employee.isOwner &&
                    !employeeIsSelf
                  const customOverrideCount =
                    employee.permissionOverrides.granted.length +
                    employee.permissionOverrides.revoked.length
                  const statusLabel =
                    employee.status === 'active'
                      ? 'Deactivate'
                      : employee.status === 'invited'
                        ? 'Activate'
                        : 'Reactivate'
                  const StatusIcon =
                    employee.status === 'active' ? UserX : UserCheck

                  return (
                    <tr
                      key={employee._id}
                      className="transition hover:bg-slate-800/25"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-800 text-sm font-semibold text-violet-300">
                            {getInitials(employee.name)}
                          </div>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate font-medium text-white">
                                {employee.name}
                              </p>

                              {employee.isOwner && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                                  <Lock size={10} />
                                  Protected
                                </span>
                              )}

                              {employeeIsSelf && (
                                <span className="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-300">
                                  You
                                </span>
                              )}
                            </div>

                            <p className="mt-1 truncate text-xs text-slate-400">
                              {employee.email}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${ROLE_STYLES[employee.role]}`}
                        >
                          {employee.isOwner && <Crown size={12} />}
                          {ROLE_LABELS[employee.role]}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${STATUS_STYLES[employee.status]}`}
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-current" />
                          {STATUS_LABELS[employee.status]}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex flex-col gap-1">
                          <span className="text-sm text-slate-300">
                            {employee.isOwner
                              ? 'Full access'
                              : `${employee.permissions.length} permissions`}
                          </span>

                          {customOverrideCount > 0 ? (
                            <span className="w-fit rounded-full border border-violet-500/25 bg-violet-500/10 px-2 py-0.5 text-[10px] font-medium text-violet-300">
                              Custom ({customOverrideCount})
                            </span>
                          ) : (
                            <span className="text-xs text-slate-500">
                              {employee.isOwner
                                ? 'Owner role'
                                : 'Role defaults'}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-5 py-4 text-sm text-slate-400">
                        {formatDate(employee.createdAt)}
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openPermissions(employee)}
                            title={
                              canEditPermissions
                                ? 'Edit permissions'
                                : 'View permissions'
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
                          >
                            <KeyRound size={14} />
                            {canEditPermissions ? 'Permissions' : 'View'}
                          </button>

                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEditForm(employee)}
                              title="Edit employee"
                              aria-label={`Edit ${employee.name}`}
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white"
                            >
                              <Pencil size={15} />
                            </button>
                          )}

                          {canChangeStatus && (
                            <button
                              type="button"
                              onClick={() =>
                                openStatusConfirm(employee)
                              }
                              title={`${statusLabel} employee`}
                              aria-label={`${statusLabel} ${employee.name}`}
                              className={`flex h-8 w-8 items-center justify-center rounded-lg border ${
                                employee.status === 'active'
                                  ? 'border-rose-500/20 text-rose-300 hover:bg-rose-500/10'
                                  : 'border-emerald-500/20 text-emerald-300 hover:bg-emerald-500/10'
                              }`}
                            >
                              <StatusIcon size={15} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="employee-form-title"
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
          >
            <form onSubmit={handleSubmit}>
              <div className="flex items-start justify-between gap-4 border-b border-slate-800 p-6">
                <div>
                  <h2
                    id="employee-form-title"
                    className="text-xl font-bold text-white"
                  >
                    {editingEmployee
                      ? 'Edit Employee'
                      : 'Add Employee'}
                  </h2>
                  <p className="mt-1 text-sm text-slate-400">
                    {editingEmployee
                      ? 'Update account details and assign the right role.'
                      : 'Create a new team member account or invite an existing Shalora account.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeForm}
                  disabled={formSaving}
                  aria-label="Close employee form"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-50"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-5 p-6">
                {formError && (
                  <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
                    {formError}
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium text-slate-300">
                      Full name
                    </span>
                    <input
                      value={form.name}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          name: event.target.value,
                        }))
                      }
                      required
                      minLength={2}
                      maxLength={100}
                      placeholder="e.g. Nimal Perera"
                      className="w-full rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium text-slate-300">
                      Email address
                    </span>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          email: event.target.value,
                        }))
                      }
                      required
                      placeholder="employee@business.com"
                      className="w-full rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
                    />
                  </label>
                </div>

                {!editingEmployee && (
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium text-slate-300">
                      Initial password
                    </span>
                    <input
                      type="password"
                      value={form.password}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          password: event.target.value,
                        }))
                      }
                      minLength={8}
                      maxLength={128}
                      placeholder="Minimum 8 characters"
                      className="w-full rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
                    />
                    <span className="mt-1.5 block text-xs text-slate-500">
                      Required for a brand-new account. Leave blank if
                      this email already belongs to a Shalora user with
                      no membership yet.
                    </span>
                  </label>
                )}

                <fieldset>
                  <legend className="text-sm font-medium text-slate-300">
                    Role
                  </legend>

                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    {EMPLOYEE_ROLES.map((role) => {
                      const selected = form.role === role
                      const roleDisabled = Boolean(
                        editingEmployee &&
                          isCurrentUser(editingEmployee)
                      )

                      return (
                        <label
                          key={role}
                          className={`relative flex gap-3 rounded-xl border p-3.5 transition ${
                            selected
                              ? 'border-violet-500 bg-violet-500/10'
                              : 'border-slate-800 bg-slate-950/40 hover:border-slate-700'
                          } ${
                            roleDisabled
                              ? 'cursor-not-allowed opacity-60'
                              : 'cursor-pointer'
                          }`}
                        >
                          <input
                            type="radio"
                            name="employee-role"
                            value={role}
                            checked={selected}
                            disabled={roleDisabled}
                            onChange={() =>
                              setForm((current) => ({
                                ...current,
                                role,
                              }))
                            }
                            className="sr-only"
                          />

                          <span
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                              selected
                                ? 'border-violet-400 bg-violet-500 text-white'
                                : 'border-slate-600'
                            }`}
                          >
                            {selected && <Check size={13} />}
                          </span>

                          <span>
                            <span className="block text-sm font-medium text-white">
                              {ROLE_LABELS[role]}
                            </span>
                            <span className="mt-0.5 block text-xs leading-5 text-slate-400">
                              {ROLE_DESCRIPTIONS[role]}
                            </span>
                          </span>
                        </label>
                      )
                    })}
                  </div>

                  {editingEmployee && isCurrentUser(editingEmployee) && (
                    <p className="mt-2 text-xs text-amber-300/80">
                      You cannot change your own role.
                    </p>
                  )}
                </fieldset>

                {!editingEmployee && (
                  <fieldset>
                    <legend className="text-sm font-medium text-slate-300">
                      Membership status
                    </legend>

                    <div className="mt-2 grid gap-3 sm:grid-cols-2">
                      {(
                        [
                          {
                            value: 'active' as const,
                            label: 'Active',
                            description:
                              'Can sign in and use permitted features immediately.',
                          },
                          {
                            value: 'invited' as const,
                            label: 'Invited',
                            description:
                              'Access stays blocked until an Owner or Admin activates the membership.',
                          },
                        ]
                      ).map((option) => {
                        const selected =
                          form.status === option.value

                        return (
                          <label
                            key={option.value}
                            className={`flex cursor-pointer gap-3 rounded-xl border p-3.5 transition ${
                              selected
                                ? 'border-violet-500 bg-violet-500/10'
                                : 'border-slate-800 bg-slate-950/40 hover:border-slate-700'
                            }`}
                          >
                            <input
                              type="radio"
                              name="employee-status"
                              value={option.value}
                              checked={selected}
                              onChange={() =>
                                setForm((current) => ({
                                  ...current,
                                  status: option.value,
                                }))
                              }
                              className="sr-only"
                            />

                            <span
                              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                                selected
                                  ? 'border-violet-400 bg-violet-500 text-white'
                                  : 'border-slate-600'
                              }`}
                            >
                              {selected && <Check size={13} />}
                            </span>

                            <span>
                              <span className="block text-sm font-medium text-white">
                                {option.label}
                              </span>
                              <span className="mt-0.5 block text-xs leading-5 text-slate-400">
                                {option.description}
                              </span>
                            </span>
                          </label>
                        )
                      })}
                    </div>
                  </fieldset>
                )}
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-800 p-6">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={formSaving}
                  className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={formSaving}
                  className="rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
                >
                  {formSaving
                    ? 'Saving...'
                    : editingEmployee
                      ? 'Save Changes'
                      : form.status === 'invited'
                        ? 'Create Invitation'
                        : 'Add Employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {permissionEmployee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="permissions-title"
            className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-800 p-6">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id="permissions-title"
                    className="text-xl font-bold text-white"
                  >
                    Employee Permissions
                  </h2>

                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${ROLE_STYLES[permissionEmployee.role]}`}
                  >
                    {permissionEmployee.isOwner && <Crown size={12} />}
                    {ROLE_LABELS[permissionEmployee.role]}
                  </span>
                </div>

                <p className="mt-1 text-sm text-slate-400">
                  {permissionEmployee.name} · {permissionEmployee.email}
                </p>
              </div>

              <button
                type="button"
                onClick={closePermissions}
                disabled={permissionSaving}
                aria-label="Close permissions"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-5 p-6">
              {permissionError && (
                <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
                  {permissionError}
                </div>
              )}

              {!permissionsEditable && (
                <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-950/40 px-4 py-3 text-sm text-slate-400">
                  <Lock
                    size={17}
                    className="mt-0.5 shrink-0 text-slate-500"
                  />
                  <p>
                    {permissionEmployee.isOwner
                      ? 'The Business Owner always has full access. Owner permissions cannot be changed.'
                      : 'Only the Business Owner can change employee permissions. You can review the effective permissions below.'}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-950/40 px-3 py-1.5">
                  <ShieldCheck size={14} className="text-violet-400" />
                  {selectedPermissions.length} of {ALL_PERMISSIONS.length}{' '}
                  permissions
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-emerald-300">
                  {pendingOverrides.granted.length} granted
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/20 bg-rose-500/10 px-3 py-1.5 text-rose-300">
                  {pendingOverrides.revoked.length} revoked
                </span>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {PERMISSION_GROUPS.map((group) => (
                  <div
                    key={group.title}
                    className="rounded-xl border border-slate-800 bg-slate-950/40 p-4"
                  >
                    <h3 className="text-sm font-semibold text-white">
                      {group.title}
                    </h3>

                    <div className="mt-3 space-y-2">
                      {group.permissions.map((permission) => {
                        const checked =
                          selectedPermissions.includes(permission)
                        const roleDefaults =
                          ROLE_PERMISSIONS[permissionEmployee.role]
                        const customGranted =
                          checked &&
                          !roleDefaults.includes(permission)
                        const customRevoked =
                          !checked &&
                          roleDefaults.includes(permission)
                        const restrictionNote = getRestrictionNote(
                          permission,
                          permissionEmployee.role
                        )
                        const hardRestricted =
                          permission ===
                            PERMISSIONS.EMPLOYEES_MANAGE_PERMISSIONS ||
                          (permissionEmployee.role !== 'admin' &&
                            (permission ===
                              PERMISSIONS.APPROVALS_APPROVE ||
                              permission ===
                                PERMISSIONS.APPROVALS_REJECT))
                        const disabled =
                          !permissionsEditable || hardRestricted

                        return (
                          <label
                            key={permission}
                            className={`flex items-start gap-3 rounded-lg border px-3 py-2.5 text-sm transition ${
                              checked
                                ? 'border-violet-500/25 bg-violet-500/5'
                                : 'border-slate-800/80'
                            } ${
                              disabled
                                ? 'cursor-not-allowed opacity-70'
                                : 'cursor-pointer hover:bg-slate-800/40'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={disabled}
                              onChange={() =>
                                togglePermission(permission)
                              }
                              className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-900 accent-violet-600"
                            />

                            <span className="min-w-0 flex-1">
                              <span className="block font-medium text-slate-200">
                                {PERMISSION_LABELS[permission]}
                              </span>
                              <span className="block text-xs text-slate-500">
                                {permission}
                              </span>
                              {restrictionNote && (
                                <span className="mt-1.5 block text-xs text-amber-300/80">
                                  {restrictionNote}
                                </span>
                              )}
                            </span>

                            <span className="flex shrink-0 flex-col items-end gap-1">
                              {customGranted && (
                                <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                                  Granted
                                </span>
                              )}
                              {customRevoked && (
                                <span className="rounded-full border border-rose-500/20 bg-rose-500/10 px-2 py-0.5 text-[10px] font-medium text-rose-300">
                                  Revoked
                                </span>
                              )}
                            </span>
                          </label>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 p-6">
              <p className="text-xs text-slate-500">
                Permissions are relative to the role defaults. Hard
                security rules are always enforced by the server.
              </p>

              <div className="flex flex-wrap gap-2">
                {permissionsEditable && (
                  <button
                    type="button"
                    onClick={resetPermissionsToRoleDefaults}
                    disabled={permissionSaving}
                    className="flex items-center gap-2 rounded-lg border border-slate-700 px-3.5 py-2.5 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                  >
                    <RotateCcw size={15} />
                    Reset to role defaults
                  </button>
                )}

                <button
                  type="button"
                  onClick={closePermissions}
                  disabled={permissionSaving}
                  className="rounded-lg border border-slate-700 px-3.5 py-2.5 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                >
                  {permissionsEditable ? 'Cancel' : 'Close'}
                </button>

                {permissionsEditable && (
                  <button
                    type="button"
                    onClick={() => void handleSavePermissions()}
                    disabled={permissionSaving}
                    className="rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
                  >
                    {permissionSaving
                      ? 'Saving...'
                      : 'Save Permissions'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {statusTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="employee-status-title"
            className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
          >
            <div className="p-6">
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                  statusTarget.status === 'active'
                    ? 'bg-rose-500/10 text-rose-400'
                    : 'bg-emerald-500/10 text-emerald-400'
                }`}
              >
                {statusTarget.status === 'active' ? (
                  <AlertTriangle size={22} />
                ) : (
                  <UserCheck size={22} />
                )}
              </div>

              <h2
                id="employee-status-title"
                className="mt-4 text-xl font-bold text-white"
              >
                {statusTarget.status === 'active'
                  ? 'Deactivate employee?'
                  : statusTarget.status === 'invited'
                    ? 'Activate invited employee?'
                    : 'Reactivate employee?'}
              </h2>

              <p className="mt-2 text-sm leading-6 text-slate-400">
                {statusTarget.status === 'active'
                  ? `${statusTarget.name} will immediately lose access to this business. Their account and history will be kept.`
                  : `${statusTarget.name} will regain access to this business with their assigned role and permissions.`}
              </p>

              {statusError && (
                <div className="mt-4 rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
                  {statusError}
                </div>
              )}

              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={closeStatusConfirm}
                  disabled={statusSaving}
                  className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={() => void handleStatusChange()}
                  disabled={statusSaving}
                  className={`rounded-lg px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60 ${
                    statusTarget.status === 'active'
                      ? 'bg-rose-600 hover:bg-rose-500'
                      : 'bg-emerald-600 hover:bg-emerald-500'
                  }`}
                >
                  {statusSaving
                    ? 'Updating...'
                    : statusTarget.status === 'active'
                      ? 'Deactivate'
                      : statusTarget.status === 'invited'
                        ? 'Activate'
                        : 'Reactivate'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default EmployeesPage
