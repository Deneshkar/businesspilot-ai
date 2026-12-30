import test from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'

import Membership from '../src/models/Membership'
import {
  PERMISSIONS,
  ROLE_PERMISSIONS,
  type Role,
} from '../src/config/permissions'
import {
  hasPermission,
  isApprovalReviewerRole,
  resolvePermissions,
} from '../src/utils/permissions'
import { requirePermission, requireRole } from '../src/middleware/permission.middleware'
import type { BusinessRequest } from '../src/middleware/business.middleware'

test('owner always receives every permission even when overrides revoke them', () => {
  const resolved = resolvePermissions('owner', {
    granted: [],
    revoked: Object.values(PERMISSIONS),
  })

  assert.deepEqual(
    [...resolved].sort(),
    [...Object.values(PERMISSIONS)].sort()
  )
  assert.equal(resolved.includes(PERMISSIONS.EMPLOYEES_MANAGE_PERMISSIONS), true)
  assert.equal(resolved.includes(PERMISSIONS.APPROVALS_APPROVE), true)
  assert.equal(resolved.includes(PERMISSIONS.APPROVALS_REJECT), true)
})

test('role defaults match the intended access', () => {
  const admin = resolvePermissions('admin')
  const manager = resolvePermissions('manager')
  const inventoryStaff = resolvePermissions('inventory_staff')
  const cashier = resolvePermissions('cashier')

  assert.equal(admin.includes(PERMISSIONS.EMPLOYEES_MANAGE_PERMISSIONS), false)
  assert.equal(admin.includes(PERMISSIONS.APPROVALS_APPROVE), true)
  assert.equal(admin.includes(PERMISSIONS.EMPLOYEES_INVITE), true)

  assert.equal(manager.includes(PERMISSIONS.APPROVALS_APPROVE), false)
  assert.equal(manager.includes(PERMISSIONS.INVENTORY_ADJUST_STOCK), true)
  assert.equal(manager.includes(PERMISSIONS.REPORTS_VIEW), true)

  assert.equal(inventoryStaff.includes(PERMISSIONS.INVENTORY_ADJUST_STOCK), true)
  assert.equal(inventoryStaff.includes(PERMISSIONS.ORDERS_VIEW), false)
  assert.equal(inventoryStaff.includes(PERMISSIONS.CUSTOMERS_VIEW), false)

  assert.equal(cashier.includes(PERMISSIONS.PAYMENTS_RECORD), true)
  assert.equal(cashier.includes(PERMISSIONS.ORDERS_CREATE), true)
  assert.equal(cashier.includes(PERMISSIONS.INVENTORY_VIEW), false)
})

test('custom overrides can grant permissions beyond role defaults', () => {
  const resolved = resolvePermissions('cashier', {
    granted: [PERMISSIONS.INVENTORY_VIEW, PERMISSIONS.REPORTS_VIEW],
  })

  assert.equal(resolved.includes(PERMISSIONS.INVENTORY_VIEW), true)
  assert.equal(resolved.includes(PERMISSIONS.REPORTS_VIEW), true)
})

test('custom overrides can revoke permissions from role defaults', () => {
  const resolved = resolvePermissions('admin', {
    revoked: [PERMISSIONS.APPROVALS_APPROVE, PERMISSIONS.SETTINGS_UPDATE],
  })

  assert.equal(resolved.includes(PERMISSIONS.APPROVALS_APPROVE), false)
  assert.equal(resolved.includes(PERMISSIONS.SETTINGS_UPDATE), false)
  assert.equal(resolved.includes(PERMISSIONS.APPROVALS_REJECT), true)
})

test('revoked overrides win if a permission is also granted', () => {
  const resolved = resolvePermissions('cashier', {
    granted: [PERMISSIONS.REPORTS_VIEW],
    revoked: [PERMISSIONS.REPORTS_VIEW],
  })

  assert.equal(resolved.includes(PERMISSIONS.REPORTS_VIEW), false)
})

test('non-owners can never receive employee permission management', () => {
  for (const role of ['admin', 'manager', 'inventory_staff', 'cashier'] as const) {
    const resolved = resolvePermissions(role, {
      granted: [PERMISSIONS.EMPLOYEES_MANAGE_PERMISSIONS],
    })

    assert.equal(
      resolved.includes(PERMISSIONS.EMPLOYEES_MANAGE_PERMISSIONS),
      false,
      `${role} should not receive permission management`
    )
  }
})

test('non-reviewer roles can never receive approval decision permissions', () => {
  for (const role of ['manager', 'inventory_staff', 'cashier'] as const) {
    const resolved = resolvePermissions(role, {
      granted: [
        PERMISSIONS.APPROVALS_APPROVE,
        PERMISSIONS.APPROVALS_REJECT,
      ],
    })

    assert.equal(
      resolved.includes(PERMISSIONS.APPROVALS_APPROVE),
      false,
      `${role} should not receive approvals.approve`
    )
    assert.equal(
      resolved.includes(PERMISSIONS.APPROVALS_REJECT),
      false,
      `${role} should not receive approvals.reject`
    )
  }
})

test('invalid and legacy roles resolve to no permissions', () => {
  assert.deepEqual(resolvePermissions('staff' as Role), [])
})

test('hasPermission and approval reviewer helper reflect resolved access', () => {
  assert.equal(
    hasPermission('cashier', undefined, PERMISSIONS.PAYMENTS_RECORD),
    true
  )
  assert.equal(
    hasPermission(
      'cashier',
      { revoked: [PERMISSIONS.PAYMENTS_RECORD] },
      PERMISSIONS.PAYMENTS_RECORD
    ),
    false
  )
  assert.equal(isApprovalReviewerRole('owner'), true)
  assert.equal(isApprovalReviewerRole('admin'), true)
  assert.equal(isApprovalReviewerRole('manager'), false)
})

test('permission middleware allows a permitted request', () => {
  const req = {
    businessPermissions: [PERMISSIONS.INVENTORY_VIEW],
  } as BusinessRequest
  let nextCalled = false

  requirePermission(PERMISSIONS.INVENTORY_VIEW)(
    req,
    {} as never,
    () => {
      nextCalled = true
    }
  )

  assert.equal(nextCalled, true)
})

test('permission middleware returns 403 when permission is missing', () => {
  const req = {
    businessPermissions: [PERMISSIONS.DASHBOARD_VIEW],
  } as BusinessRequest
  const res = createResponse()
  let nextCalled = false

  requirePermission(PERMISSIONS.INVENTORY_VIEW)(
    req,
    res as never,
    () => {
      nextCalled = true
    }
  )

  assert.equal(nextCalled, false)
  assert.equal(res.statusCode, 403)
  assert.equal(res.body?.success, false)
})

test('permission middleware returns 403 when permissions are not resolved', () => {
  const res = createResponse()
  let nextCalled = false

  requirePermission(PERMISSIONS.DASHBOARD_VIEW)(
    {} as BusinessRequest,
    res as never,
    () => {
      nextCalled = true
    }
  )

  assert.equal(nextCalled, false)
  assert.equal(res.statusCode, 403)
})

test('role middleware enforces hard role rules', () => {
  const allowedReq = { businessRole: 'owner' } as BusinessRequest
  let allowedNext = false

  requireRole('owner')(allowedReq, {} as never, () => {
    allowedNext = true
  })

  assert.equal(allowedNext, true)

  const deniedReq = { businessRole: 'admin' } as BusinessRequest
  const res = createResponse()
  let deniedNext = false

  requireRole('owner')(deniedReq, res as never, () => {
    deniedNext = true
  })

  assert.equal(deniedNext, false)
  assert.equal(res.statusCode, 403)
})

test('every role defines a non-empty default permission set', () => {
  for (const role of Object.keys(ROLE_PERMISSIONS) as Role[]) {
    assert.ok(ROLE_PERMISSIONS[role].length > 0)
  }
})

test('membership schema accepts new roles and custom overrides', async () => {
  const membership = new Membership({
    userId: new mongoose.Types.ObjectId(),
    businessId: new mongoose.Types.ObjectId(),
    role: 'cashier',
    permissionOverrides: {
      granted: [PERMISSIONS.REPORTS_VIEW],
      revoked: [PERMISSIONS.PAYMENTS_RECORD],
    },
  })

  await membership.validate()
})

test('membership schema rejects the legacy staff role', async () => {
  const membership = new Membership({
    userId: new mongoose.Types.ObjectId(),
    businessId: new mongoose.Types.ObjectId(),
    role: 'staff',
  })

  await assert.rejects(
    () => membership.validate(),
    /is not a valid enum value/
  )
})

test('membership schema rejects overlapping permission overrides', async () => {
  const membership = new Membership({
    userId: new mongoose.Types.ObjectId(),
    businessId: new mongoose.Types.ObjectId(),
    role: 'cashier',
    permissionOverrides: {
      granted: [PERMISSIONS.REPORTS_VIEW],
      revoked: [PERMISSIONS.REPORTS_VIEW],
    },
  })

  await assert.rejects(
    () => membership.validate(),
    /cannot be both granted and revoked/
  )
})

test('membership schema rejects custom overrides for owners', async () => {
  const membership = new Membership({
    userId: new mongoose.Types.ObjectId(),
    businessId: new mongoose.Types.ObjectId(),
    role: 'owner',
    permissionOverrides: {
      revoked: [PERMISSIONS.APPROVALS_APPROVE],
    },
  })

  await assert.rejects(
    () => membership.validate(),
    /Owner memberships cannot have custom permission overrides/
  )
})

function createResponse() {
  const res: {
    statusCode: number
    body?: { success?: boolean; message?: string }
    status: (code: number) => typeof res
    json: (body: { success?: boolean; message?: string }) => typeof res
  } = {
    statusCode: 200,
    status(code) {
      this.statusCode = code
      return this
    },
    json(body) {
      this.body = body
      return this
    },
  }

  return res
}
