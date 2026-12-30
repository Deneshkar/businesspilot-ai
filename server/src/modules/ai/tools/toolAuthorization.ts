import mongoose from 'mongoose'

import Membership from '../../../models/Membership'
import {
  ROLES,
  type Permission,
  type Role,
} from '../../../config/permissions'
import { resolvePermissions } from '../../../utils/permissions'
import {
  BadRequestError,
  ForbiddenError,
} from '../../../utils/errors'
import { getToolPermission } from './toolPermissions'

export const AI_TOOL_PERMISSION_DENIED = 'AI_TOOL_PERMISSION_DENIED'

export class AIToolPermissionError extends ForbiddenError {
  readonly code = AI_TOOL_PERMISSION_DENIED
  readonly toolName: string
  readonly requiredPermission: Permission

  constructor(
    toolName: string,
    requiredPermission: Permission,
    message = `Permission denied: "${toolName}" requires the "${requiredPermission}" permission.`
  ) {
    super(message)
    this.name = 'AIToolPermissionError'
    this.toolName = toolName
    this.requiredPermission = requiredPermission
  }
}

export interface AIToolActorContext {
  userId: string
  businessId: string
  membershipId: string
  role: Role
  permissions: Permission[]
}

const loadActiveActor = async (
  businessId: string,
  userId: string
): Promise<AIToolActorContext | null> => {
  if (
    !mongoose.isValidObjectId(businessId) ||
    !mongoose.isValidObjectId(userId)
  ) {
    return null
  }

  const membership = await Membership.findOne({
    userId,
    businessId,
    status: 'active',
  })

  if (!membership) {
    return null
  }

  const role = membership.role as Role

  if (!(ROLES as readonly string[]).includes(role)) {
    return null
  }

  return {
    userId,
    businessId,
    membershipId: membership._id.toString(),
    role,
    permissions: resolvePermissions(role, membership.permissionOverrides),
  }
}

export const resolveAIToolActor = async (
  businessId: string,
  userId: string
): Promise<AIToolActorContext> => {
  if (
    !mongoose.isValidObjectId(businessId) ||
    !mongoose.isValidObjectId(userId)
  ) {
    throw new ForbiddenError(
      'Invalid authenticated business or user identity'
    )
  }

  const actor = await loadActiveActor(businessId, userId)

  if (!actor) {
    throw new ForbiddenError(
      'Active business membership required for AI tool execution'
    )
  }

  return actor
}

export const assertToolAuthorized = async (
  toolName: string,
  businessId: string,
  userId: string
): Promise<AIToolActorContext> => {
  const requiredPermission = getToolPermission(toolName)

  if (!requiredPermission) {
    throw new BadRequestError(`Unknown business tool: ${toolName}`)
  }

  if (
    !mongoose.isValidObjectId(businessId) ||
    !mongoose.isValidObjectId(userId)
  ) {
    throw new AIToolPermissionError(
      toolName,
      requiredPermission,
      'Permission denied: invalid authenticated business or user identity.'
    )
  }

  const actor = await loadActiveActor(businessId, userId)

  if (!actor) {
    throw new AIToolPermissionError(
      toolName,
      requiredPermission,
      'Permission denied: an active business membership is required to execute this AI tool.'
    )
  }

  if (!actor.permissions.includes(requiredPermission)) {
    throw new AIToolPermissionError(toolName, requiredPermission)
  }

  return actor
}
