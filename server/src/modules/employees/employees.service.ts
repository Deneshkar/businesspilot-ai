import argon2 from 'argon2'
import mongoose from 'mongoose'

import Membership from '../../models/Membership'
import User from '../../models/User'
import {
  PERMISSIONS,
  type Permission,
  type Role,
} from '../../config/permissions'
import { resolvePermissions } from '../../utils/permissions'
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../utils/errors'
import type {
  CreateEmployeeInput,
  UpdateEmployeeInput,
  UpdateEmployeePermissionsInput,
  UpdateEmployeeStatusInput,
} from './employees.validation'

export type EmployeeStatus = 'active' | 'invited' | 'suspended'

interface MembershipLike {
  _id: { toString(): string }
  userId: { toString(): string }
  role: string
  status: string
  permissionOverrides?: {
    granted?: string[] | null
    revoked?: string[] | null
  } | null
  createdAt?: Date | string | null
  updatedAt?: Date | string | null
}

interface UserLike {
  name: string
  email: string
  isActive: boolean
}

export interface EmployeeDTO {
  _id: string
  userId: string
  name: string
  email: string
  accountActive: boolean
  role: Role
  status: EmployeeStatus
  permissions: Permission[]
  permissionOverrides: {
    granted: Permission[]
    revoked: Permission[]
  }
  isOwner: boolean
  createdAt: string | null
  updatedAt: string | null
}

const toIsoString = (value?: Date | string | null) =>
  value ? new Date(value).toISOString() : null

const serializeEmployee = (
  membership: MembershipLike,
  user: UserLike | null
): EmployeeDTO => {
  const role = membership.role as Role
  const granted = (membership.permissionOverrides?.granted ?? []) as Permission[]
  const revoked = (membership.permissionOverrides?.revoked ?? []) as Permission[]

  return {
    _id: membership._id.toString(),
    userId: membership.userId.toString(),
    name: user?.name ?? 'Unknown employee',
    email: user?.email ?? '',
    accountActive: user?.isActive ?? false,
    role,
    status: membership.status as EmployeeStatus,
    permissions: resolvePermissions(role, membership.permissionOverrides),
    permissionOverrides: {
      granted: [...granted],
      revoked: [...revoked],
    },
    isOwner: role === 'owner',
    createdAt: toIsoString(membership.createdAt),
    updatedAt: toIsoString(membership.updatedAt),
  }
}

const assertEmployeeActor = async (
  businessId: string,
  actorUserId: string,
  requiredPermission: Permission
) => {
  if (
    !mongoose.isValidObjectId(businessId) ||
    !mongoose.isValidObjectId(actorUserId)
  ) {
    throw new ForbiddenError('Invalid business or employee identity')
  }

  const actor = await Membership.findOne({
    userId: actorUserId,
    businessId,
    status: 'active',
  })

  if (!actor) {
    throw new ForbiddenError('Active business membership required')
  }

  const role = actor.role as Role
  const permissions = resolvePermissions(role, actor.permissionOverrides)

  if (!permissions.includes(requiredPermission)) {
    throw new ForbiddenError(
      'You do not have permission to manage employees'
    )
  }

  return actor
}

const getEmployeeUser = async (userId: unknown) => {
  const user = await User.findById(userId).select('name email isActive')

  if (!user) {
    throw new NotFoundError('Employee account not found')
  }

  return user
}

const sanitizeOverridesForRole = (
  role: Role,
  overrides?: {
    granted?: string[] | null
    revoked?: string[] | null
  } | null
) => {
  const restrictedPermissions = new Set<string>([
    PERMISSIONS.EMPLOYEES_MANAGE_PERMISSIONS,
  ])

  if (role !== 'admin') {
    restrictedPermissions.add(PERMISSIONS.APPROVALS_APPROVE)
    restrictedPermissions.add(PERMISSIONS.APPROVALS_REJECT)
  }

  return {
    granted: (overrides?.granted ?? []).filter(
      (permission) => !restrictedPermissions.has(permission)
    ) as Permission[],
    revoked: (overrides?.revoked ?? []).filter(
      (permission) => !restrictedPermissions.has(permission)
    ) as Permission[],
  }
}

export const getEmployees = async (
  businessId: string,
  actorUserId: string
) => {
  await assertEmployeeActor(
    businessId,
    actorUserId,
    PERMISSIONS.EMPLOYEES_VIEW
  )

  const memberships = await Membership.find({ businessId }).sort({
    createdAt: 1,
  })

  const users = await User.find({
    _id: { $in: memberships.map((membership) => membership.userId) },
  }).select('name email isActive')

  const usersById = new Map(
    users.map((user) => [user._id.toString(), user])
  )

  return memberships
    .map((membership) =>
      serializeEmployee(
        membership,
        usersById.get(membership.userId.toString()) ?? null
      )
    )
    .sort((first, second) => Number(second.isOwner) - Number(first.isOwner))
}

export const createEmployee = async (
  businessId: string,
  actorUserId: string,
  input: CreateEmployeeInput
) => {
  await assertEmployeeActor(
    businessId,
    actorUserId,
    PERMISSIONS.EMPLOYEES_INVITE
  )

  let user = await User.findOne({ email: input.email })
  let createdUser = false

  if (user) {
    const existingMembership = await Membership.findOne({
      userId: user._id,
    })

    if (existingMembership) {
      if (existingMembership.businessId.toString() === businessId) {
        throw new ConflictError(
          'An employee with this email already exists'
        )
      }

      throw new ConflictError(
        'This email is already associated with another business'
      )
    }

    if (!user.isActive) {
      throw new BadRequestError('This user account is inactive')
    }
  } else {
    if (!input.password) {
      throw new BadRequestError(
        'Password is required to create a new employee account'
      )
    }

    const passwordHash = await argon2.hash(input.password, {
      type: argon2.argon2id,
    })

    user = await User.create({
      name: input.name,
      email: input.email,
      passwordHash,
    })
    createdUser = true
  }

  try {
    const membership = await Membership.create({
      userId: user._id,
      businessId,
      role: input.role,
      status: input.status,
    })

    return serializeEmployee(membership, user)
  } catch (error) {
    if (createdUser) {
      await User.deleteOne({ _id: user._id })
    }

    throw error
  }
}

export const updateEmployee = async (
  businessId: string,
  actorUserId: string,
  employeeId: string,
  input: UpdateEmployeeInput
) => {
  await assertEmployeeActor(
    businessId,
    actorUserId,
    PERMISSIONS.EMPLOYEES_UPDATE_ROLE
  )

  if (!mongoose.isValidObjectId(employeeId)) {
    throw new BadRequestError('Invalid employee ID')
  }

  const membership = await Membership.findOne({
    _id: employeeId,
    businessId,
  })

  if (!membership) {
    throw new NotFoundError('Employee not found')
  }

  if (membership.role === 'owner') {
    throw new ForbiddenError(
      'The business owner account cannot be modified'
    )
  }

  if ((input.role as string | undefined) === 'owner') {
    throw new BadRequestError(
      'The owner role cannot be assigned through employee management'
    )
  }

  if (
    input.role !== undefined &&
    input.role !== membership.role &&
    membership.userId.toString() === actorUserId
  ) {
    throw new ForbiddenError('You cannot change your own role')
  }

  const user = await getEmployeeUser(membership.userId)

  if (input.email && input.email !== user.email) {
    const existingUser = await User.findOne({
      email: input.email,
      _id: { $ne: user._id },
    })

    if (existingUser) {
      throw new ConflictError('An account with this email already exists')
    }
  }

  if (input.name !== undefined) {
    user.name = input.name
  }

  if (input.email !== undefined) {
    user.email = input.email
  }

  if (input.role !== undefined && input.role !== membership.role) {
    membership.role = input.role
    membership.permissionOverrides = sanitizeOverridesForRole(
      input.role,
      membership.permissionOverrides
    )
  }

  await user.save()
  await membership.save()

  return serializeEmployee(membership, user)
}

export const updateEmployeeStatus = async (
  businessId: string,
  actorUserId: string,
  employeeId: string,
  input: UpdateEmployeeStatusInput
) => {
  await assertEmployeeActor(
    businessId,
    actorUserId,
    PERMISSIONS.EMPLOYEES_SUSPEND
  )

  if (!mongoose.isValidObjectId(employeeId)) {
    throw new BadRequestError('Invalid employee ID')
  }

  const membership = await Membership.findOne({
    _id: employeeId,
    businessId,
  })

  if (!membership) {
    throw new NotFoundError('Employee not found')
  }

  if (membership.role === 'owner') {
    throw new ForbiddenError(
      'The business owner membership cannot be changed'
    )
  }

  if (membership.userId.toString() === actorUserId) {
    throw new ForbiddenError(
      'You cannot change your own membership status'
    )
  }

  membership.status = input.status
  await membership.save()

  const user = await getEmployeeUser(membership.userId)

  return serializeEmployee(membership, user)
}

export const updateEmployeePermissions = async (
  businessId: string,
  actorUserId: string,
  employeeId: string,
  input: UpdateEmployeePermissionsInput
) => {
  const actor = await assertEmployeeActor(
    businessId,
    actorUserId,
    PERMISSIONS.EMPLOYEES_MANAGE_PERMISSIONS
  )

  if (actor.role !== 'owner') {
    throw new ForbiddenError(
      'Only the business owner can manage employee permissions'
    )
  }

  if (!mongoose.isValidObjectId(employeeId)) {
    throw new BadRequestError('Invalid employee ID')
  }

  const membership = await Membership.findOne({
    _id: employeeId,
    businessId,
  })

  if (!membership) {
    throw new NotFoundError('Employee not found')
  }

  if (membership.role === 'owner') {
    throw new ForbiddenError(
      'The business owner always has every permission'
    )
  }

  if (membership.userId.toString() === actorUserId) {
    throw new ForbiddenError('You cannot manage your own permissions')
  }

  const granted = [...new Set(input.granted)]
  const revoked = [...new Set(input.revoked)]

  if (granted.some((permission) => revoked.includes(permission))) {
    throw new BadRequestError(
      'A permission cannot be both granted and revoked'
    )
  }

  if (granted.includes(PERMISSIONS.EMPLOYEES_MANAGE_PERMISSIONS)) {
    throw new BadRequestError(
      'Only the business owner can hold employee permission management'
    )
  }

  const targetRole = membership.role as Role

  if (
    targetRole !== 'admin' &&
    (granted.includes(PERMISSIONS.APPROVALS_APPROVE) ||
      granted.includes(PERMISSIONS.APPROVALS_REJECT))
  ) {
    throw new BadRequestError(
      'Only Admins and the business owner can hold approval decision permissions'
    )
  }

  membership.permissionOverrides = {
    granted,
    revoked,
  }
  await membership.save()

  const user = await getEmployeeUser(membership.userId)

  return serializeEmployee(membership, user)
}
