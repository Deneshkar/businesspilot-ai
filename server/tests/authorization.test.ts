
import { beforeAll, afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import request from 'supertest'
import mongoose from 'mongoose'
import { MongoMemoryReplSet } from 'mongodb-memory-server'

import app from '../src/app'
import { generateAccessToken } from '../src/utils/token'

import User from '../src/models/User'
import Business from '../src/models/Business'
import Membership from '../src/models/Membership'
import Product from '../src/models/Product'
import Customer from '../src/models/Customer'
import Order from '../src/models/Order'
import Approval from '../src/models/Approval'
import AIActivity from '../src/models/AIActivity'

import {
  PERMISSIONS,
  ROLE_PERMISSIONS,
  type Role,
  type Permission,
} from '../src/config/permissions'
import { approveAndExecuteRequest } from '../src/modules/approvals/approvals.service'
import { updateEmployeePermissions } from '../src/modules/employees/employees.service'
import {
  businessTools,
  executeBusinessTool,
  getAuthorizedBusinessTools,
} from '../src/modules/ai/tools'
import {
  AIToolPermissionError,
  AI_TOOL_PERMISSION_DENIED,
} from '../src/modules/ai/tools/toolAuthorization'
import {
  TOOL_PERMISSIONS,
  getToolPermission,
} from '../src/modules/ai/tools/toolPermissions'
import { ForbiddenError } from '../src/utils/errors'

const { groqCreateMock } = vi.hoisted(() => ({
  groqCreateMock: vi.fn(),
}))

vi.mock('../src/config/groq', () => ({
  default: {
    chat: {
      completions: {
        create: groqCreateMock,
      },
    },
  },
}))

let replSet: MongoMemoryReplSet

interface Actor {
  userId: string
  businessId: string
  token: string
  role: Role
  membershipId: string
}

const createUser = async (name: string, email: string) => {
  return User.create({
    name,
    email,
    passwordHash: 'test-password-hash',
  })
}

const createActor = async (
  role: Role,
  overrides?: {
    granted?: Permission[]
    revoked?: Permission[]
  }
): Promise<Actor> => {
  const owner = await createUser(
    'Test Owner',
    `owner-${new mongoose.Types.ObjectId()}@test.com`
  )

  const business = await Business.create({
    name: `Test Electronics ${new mongoose.Types.ObjectId()}`,
    businessType: 'electronics_retail',
    ownerId: owner._id,
  })

  let actor = owner

  if (role !== 'owner') {
    actor = await createUser(
      `Test ${role}`,
      `${role}-${new mongoose.Types.ObjectId()}@test.com`
    )
  }

  const membership = await Membership.create({
    userId: actor._id,
    businessId: business._id,
    role,
    status: 'active',
    permissionOverrides: {
      granted: overrides?.granted ?? [],
      revoked: overrides?.revoked ?? [],
    },
  })

  return {
    userId: actor._id.toString(),
    businessId: business._id.toString(),
    token: generateAccessToken(actor._id.toString()),
    role,
    membershipId: membership._id.toString(),
  }
}

const addMember = async (
  businessId: string,
  role: Role,
  overrides?: {
    granted?: Permission[]
    revoked?: Permission[]
  }
): Promise<Actor> => {
  const user = await createUser(
    `Test ${role}`,
    `${role}-${new mongoose.Types.ObjectId()}@test.com`
  )

  const membership = await Membership.create({
    userId: user._id,
    businessId,
    role,
    status: 'active',
    permissionOverrides: {
      granted: overrides?.granted ?? [],
      revoked: overrides?.revoked ?? [],
    },
  })

  return {
    userId: user._id.toString(),
    businessId,
    token: generateAccessToken(user._id.toString()),
    role,
    membershipId: membership._id.toString(),
  }
}

const auth = (token: string) => ({
  Authorization: `Bearer ${token}`,
})

const mockGroqToolCall = (
  toolName: string,
  args: Record<string, unknown>,
  finalContent: string
) => {
  groqCreateMock
    .mockResolvedValueOnce({
      choices: [
        {
          message: {
            role: 'assistant',
            content: null,
            tool_calls: [
              {
                id: `call-${new mongoose.Types.ObjectId()}`,
                type: 'function',
                function: {
                  name: toolName,
                  arguments: JSON.stringify(args),
                },
              },
            ],
          },
        },
      ],
    })
    .mockResolvedValueOnce({
      choices: [
        {
          message: {
            role: 'assistant',
            content: finalContent,
          },
        },
      ],
    })
}

const createProduct = async (
  businessId: string,
  overrides: Record<string, unknown> = {}
) => {
  return Product.create({
    businessId,
    name: 'Samsung Galaxy S25',
    sku: `S25-${new mongoose.Types.ObjectId()}`,
    category: 'Smartphones',
    brand: 'Samsung',
    purchasePrice: 200000,
    sellingPrice: 250000,
    quantity: 10,
    lowStockThreshold: 5,
    ...overrides,
  })
}

const createCustomer = async (businessId: string) => {
  return Customer.create({
    businessId,
    name: 'Kasun Perera',
    email: `kasun-${new mongoose.Types.ObjectId()}@test.com`,
    phone: '0771234567',
  })
}

const createOrder = async (
  businessId: string,
  customerId: mongoose.Types.ObjectId,
  product: {
    _id: mongoose.Types.ObjectId
    name: string
    sku: string
    sellingPrice: number
  }
) => {
  return Order.create({
    businessId,
    customerId,
    orderNumber: `TEST-${new mongoose.Types.ObjectId()}`,
    items: [
      {
        productId: product._id,
        productName: product.name,
        sku: product.sku,
        quantity: 1,
        unitPrice: product.sellingPrice,
        subtotal: product.sellingPrice,
      },
    ],
    totalAmount: product.sellingPrice,
    amountPaid: 0,
    payments: [],
    status: 'pending',
    paymentStatus: 'unpaid',
  })
}

const createApproval = async (
  businessId: string,
  requestedBy: string,
  productId: string
) => {
  return Approval.create({
    businessId,
    requestedBy,
    type: 'inventory_stock_adjustment',
    title: 'Increase product stock',
    description: 'Test stock adjustment approval',
    risk: 'low',
    payload: {
      productId,
      adjustment: 2,
    },
    status: 'pending',
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  })
}

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({
    binary: {
      version: '6.0.14',
    },
    replSet: {
      count: 1,
    },
  })

  await mongoose.connect(replSet.getUri())
})

beforeEach(async () => {
  groqCreateMock.mockReset()

  await Promise.all([
    AIActivity.deleteMany({}),
    Approval.deleteMany({}),
    Order.deleteMany({}),
    Product.deleteMany({}),
    Customer.deleteMany({}),
    Membership.deleteMany({}),
    Business.deleteMany({}),
    User.deleteMany({}),
  ])
})

afterAll(async () => {
  await mongoose.disconnect()
  await replSet.stop()
})

describe('Authentication', () => {
  it('rejects requests without an access token', async () => {
    const response = await request(app)
      .get('/api/v1/inventory')

    expect(response.status).toBe(401)
  })

  it('rejects invalid access tokens', async () => {
    const response = await request(app)
      .get('/api/v1/inventory')
      .set(auth('invalid-token'))

    expect(response.status).toBe(401)
  })

  it('returns the resolved role and permissions from /business/me', async () => {
    const cashier = await createActor('cashier', {
      granted: [PERMISSIONS.REPORTS_VIEW],
    })

    const response = await request(app)
      .get('/api/v1/business/me')
      .set(auth(cashier.token))

    expect(response.status).toBe(200)
    expect(response.body.data.role).toBe('cashier')
    expect(response.body.data.permissions).toContain(PERMISSIONS.ORDERS_VIEW)
    expect(response.body.data.permissions).toContain(PERMISSIONS.REPORTS_VIEW)
    expect(response.body.data.permissions).not.toContain(
      PERMISSIONS.APPROVALS_APPROVE
    )

    const owner = await createActor('owner')
    const ownerResponse = await request(app)
      .get('/api/v1/business/me')
      .set(auth(owner.token))

    expect(ownerResponse.status).toBe(200)
    expect(ownerResponse.body.data.role).toBe('owner')
    expect(ownerResponse.body.data.permissions).toEqual(
      expect.arrayContaining(Object.values(PERMISSIONS))
    )
  })

  it('rejects users without an active membership', async () => {
    const user = await createUser(
      'No Membership',
      'no-membership@test.com'
    )

    const response = await request(app)
      .get('/api/v1/inventory')
      .set(auth(generateAccessToken(user._id.toString())))

    expect(response.status).toBe(403)
  })
})

describe('Inventory authorization', () => {
  it('allows an Owner to create a product', async () => {
    const actor = await createActor('owner')

    const response = await request(app)
      .post('/api/v1/inventory')
      .set(auth(actor.token))
      .send({
        name: 'Samsung Galaxy S25',
        sku: 'S25-OWNER',
        category: 'Smartphones',
        purchasePrice: 200000,
        sellingPrice: 250000,
        quantity: 10,
      })

    expect(response.status).toBe(201)
    expect(response.body.success).toBe(true)
  })

  it('allows Inventory Staff to create a product', async () => {
    const actor = await createActor('inventory_staff')

    const response = await request(app)
      .post('/api/v1/inventory')
      .set(auth(actor.token))
      .send({
        name: 'Samsung Galaxy S25',
        sku: 'S25-STAFF',
        category: 'Smartphones',
        purchasePrice: 200000,
        sellingPrice: 250000,
        quantity: 10,
      })

    expect(response.status).toBe(201)
  })

  it('denies Cashier permission to delete a product', async () => {
    const actor = await createActor('cashier')
    const product = await createProduct(actor.businessId)

    const response = await request(app)
      .delete(`/api/v1/inventory/${product._id}`)
      .set(auth(actor.token))

    expect(response.status).toBe(403)

    const unchangedProduct = await Product.findById(product._id)
    expect(unchangedProduct?.isActive).toBe(true)
  })

  it('denies access when inventory.view is revoked', async () => {
    const actor = await createActor('inventory_staff', {
      revoked: [PERMISSIONS.INVENTORY_VIEW],
    })

    const response = await request(app)
      .get('/api/v1/inventory')
      .set(auth(actor.token))

    expect(response.status).toBe(403)
  })
})

describe('Customer authorization', () => {
  it('allows Cashier to view customers', async () => {
    const actor = await createActor('cashier')
    await createCustomer(actor.businessId)

    const response = await request(app)
      .get('/api/v1/customers')
      .set(auth(actor.token))

    expect(response.status).toBe(200)
    expect(response.body.count).toBe(1)
  })

  it('allows custom permission grants', async () => {
    const actor = await createActor('inventory_staff', {
      granted: [PERMISSIONS.CUSTOMERS_VIEW],
    })

    await createCustomer(actor.businessId)

    const response = await request(app)
      .get('/api/v1/customers')
      .set(auth(actor.token))

    expect(response.status).toBe(200)
    expect(response.body.count).toBe(1)
  })
})

describe('Reports authorization', () => {
  it('denies Inventory Staff access to financial analytics', async () => {
    const actor = await createActor('inventory_staff')

    const response = await request(app)
      .get('/api/v1/reports/analytics')
      .set(auth(actor.token))

    expect(response.status).toBe(403)
  })
})

describe('Order authorization', () => {
  it('denies Cashier permission to cancel an order', async () => {
    const actor = await createActor('cashier')
    const customer = await createCustomer(actor.businessId)
    const product = await createProduct(actor.businessId)
    const order = await createOrder(
      actor.businessId,
      customer._id,
      product
    )

    const response = await request(app)
      .patch(`/api/v1/orders/${order._id}/status`)
      .set(auth(actor.token))
      .send({ status: 'cancelled' })

    expect(response.status).toBe(403)

    const unchangedOrder = await Order.findById(order._id)
    expect(unchangedOrder?.status).toBe('pending')
  })

  it('allows Manager to cancel an eligible order', async () => {
    const actor = await createActor('manager')
    const customer = await createCustomer(actor.businessId)
    const product = await createProduct(actor.businessId)
    const order = await createOrder(
      actor.businessId,
      customer._id,
      product
    )

    const response = await request(app)
      .patch(`/api/v1/orders/${order._id}/status`)
      .set(auth(actor.token))
      .send({ status: 'cancelled' })

    expect(response.status).toBe(200)

    const updatedOrder = await Order.findById(order._id)
    expect(updatedOrder?.status).toBe('cancelled')
  })
})

describe('Payment authorization', () => {
  it('allows Cashier to view order payments', async () => {
    const actor = await createActor('cashier')
    const customer = await createCustomer(actor.businessId)
    const product = await createProduct(actor.businessId)
    const order = await createOrder(
      actor.businessId,
      customer._id,
      product
    )

    const response = await request(app)
      .get(`/api/v1/orders/${order._id}/payments`)
      .set(auth(actor.token))

    expect(response.status).toBe(200)
  })

  it('allows Cashier to record a payment', async () => {
    const actor = await createActor('cashier')
    const customer = await createCustomer(actor.businessId)
    const product = await createProduct(actor.businessId)
    const order = await createOrder(
      actor.businessId,
      customer._id,
      product
    )

    const response = await request(app)
      .post(`/api/v1/orders/${order._id}/payments`)
      .set(auth(actor.token))
      .send({
        amount: 50000,
        method: 'cash',
      })

    expect(response.status).toBe(200)
    expect(response.body.data.amountPaid).toBe(50000)
  })

  it('denies Inventory Staff permission to record payments', async () => {
    const actor = await createActor('inventory_staff')
    const customer = await createCustomer(actor.businessId)
    const product = await createProduct(actor.businessId)
    const order = await createOrder(
      actor.businessId,
      customer._id,
      product
    )

    const response = await request(app)
      .post(`/api/v1/orders/${order._id}/payments`)
      .set(auth(actor.token))
      .send({
        amount: 50000,
        method: 'cash',
      })

    expect(response.status).toBe(403)
  })
})

describe('Approval authorization', () => {
  it('denies Manager approval even with a custom approval grant', async () => {
    const actor = await createActor('manager', {
      granted: [PERMISSIONS.APPROVALS_APPROVE],
    })

    const product = await createProduct(actor.businessId)
    const approval = await createApproval(
      actor.businessId,
      actor.userId,
      product._id.toString()
    )

    const response = await request(app)
      .patch(`/api/v1/approvals/${approval._id}/approve`)
      .set(auth(actor.token))

    expect(response.status).toBe(403)

    // Also verify the independent service-layer protection.
    await expect(
      approveAndExecuteRequest(
        actor.businessId,
        approval._id.toString(),
        actor.userId
      )
    ).rejects.toBeInstanceOf(ForbiddenError)

    const unchangedApproval = await Approval.findById(approval._id)
    expect(unchangedApproval?.status).toBe('pending')
  })

  it('allows Admin to approve an eligible request', async () => {
    const actor = await createActor('admin')
    const product = await createProduct(actor.businessId)

    const approval = await createApproval(
      actor.businessId,
      actor.userId,
      product._id.toString()
    )

    const response = await request(app)
      .patch(`/api/v1/approvals/${approval._id}/approve`)
      .set(auth(actor.token))

    expect(response.status).toBe(200)
    expect(response.body.data.status).toBe('executed')

    const updatedProduct = await Product.findById(product._id)
    expect(updatedProduct?.quantity).toBe(12)
  })

  it('denies Admin approval when approval permission is revoked', async () => {
    const actor = await createActor('admin', {
      revoked: [PERMISSIONS.APPROVALS_APPROVE],
    })

    const product = await createProduct(actor.businessId)
    const approval = await createApproval(
      actor.businessId,
      actor.userId,
      product._id.toString()
    )

    const response = await request(app)
      .patch(`/api/v1/approvals/${approval._id}/approve`)
      .set(auth(actor.token))

    expect(response.status).toBe(403)
  })
})

describe('Employee management', () => {
  it('allows Owner to list employees scoped to their business', async () => {
    const owner = await createActor('owner')
    const cashier = await addMember(owner.businessId, 'cashier')
    const otherOwner = await createActor('owner')
    const otherCashier = await addMember(otherOwner.businessId, 'cashier')

    const response = await request(app)
      .get('/api/v1/employees')
      .set(auth(owner.token))

    expect(response.status).toBe(200)
    expect(response.body.count).toBe(2)

    const ids = response.body.data.map(
      (employee: { _id: string }) => employee._id
    )
    expect(ids).toContain(owner.membershipId)
    expect(ids).toContain(cashier.membershipId)
    expect(ids).not.toContain(otherCashier.membershipId)

    const ownerRow = response.body.data.find(
      (employee: { _id: string }) => employee._id === owner.membershipId
    )
    expect(ownerRow.isOwner).toBe(true)
    expect(ownerRow.permissions).toEqual(
      expect.arrayContaining(Object.values(PERMISSIONS))
    )
    expect(
      response.body.data.every(
        (employee: Record<string, unknown>) =>
          !('passwordHash' in employee)
      )
    ).toBe(true)
  })

  it('allows Admin to view employees but denies other roles', async () => {
    const admin = await createActor('admin')

    const adminResponse = await request(app)
      .get('/api/v1/employees')
      .set(auth(admin.token))

    expect(adminResponse.status).toBe(200)

    for (const role of [
      'manager',
      'inventory_staff',
      'cashier',
    ] as const) {
      const actor = await createActor(role)
      const response = await request(app)
        .get('/api/v1/employees')
        .set(auth(actor.token))

      expect(response.status).toBe(403)
    }
  })

  it('allows Owner to create an active employee with working credentials', async () => {
    const owner = await createActor('owner')
    const email = `cashier-${new mongoose.Types.ObjectId()}@test.com`

    const response = await request(app)
      .post('/api/v1/employees')
      .set(auth(owner.token))
      .send({
        name: 'New Cashier',
        email,
        password: 'StrongPass123!',
        role: 'cashier',
        status: 'active',
      })

    expect(response.status).toBe(201)
    expect(response.body.data.role).toBe('cashier')
    expect(response.body.data.status).toBe('active')
    expect(response.body.data.email).toBe(email)
    expect(response.body.data.permissions).toContain(
      PERMISSIONS.ORDERS_VIEW
    )
    expect(response.body.data.permissions).not.toContain(
      PERMISSIONS.CUSTOMERS_DELETE
    )
    expect(response.body.data).not.toHaveProperty('passwordHash')

    const loginResponse = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email,
        password: 'StrongPass123!',
      })

    expect(loginResponse.status).toBe(200)
    const token = loginResponse.body.data.accessToken

    const meResponse = await request(app)
      .get('/api/v1/business/me')
      .set(auth(token))

    expect(meResponse.status).toBe(200)
    expect(meResponse.body.data.role).toBe('cashier')
    expect(meResponse.body.data.permissions).toContain(
      PERMISSIONS.ORDERS_VIEW
    )
  })

  it('allows Admin to invite an employee and activate, then suspend, the membership', async () => {
    const admin = await createActor('admin')
    const email = `invite-${new mongoose.Types.ObjectId()}@test.com`

    const response = await request(app)
      .post('/api/v1/employees')
      .set(auth(admin.token))
      .send({
        name: 'Invited Employee',
        email,
        password: 'StrongPass123!',
        role: 'inventory_staff',
        status: 'invited',
      })

    expect(response.status).toBe(201)
    expect(response.body.data.status).toBe('invited')
    expect(response.body.data.permissions).toContain(
      PERMISSIONS.INVENTORY_VIEW
    )

    const employeeId = response.body.data._id

    const loginResponse = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email,
        password: 'StrongPass123!',
      })

    expect(loginResponse.status).toBe(200)
    const employeeToken = loginResponse.body.data.accessToken

    const invitedAccess = await request(app)
      .get('/api/v1/business/me')
      .set(auth(employeeToken))

    expect(invitedAccess.status).toBe(403)

    const activateResponse = await request(app)
      .patch(`/api/v1/employees/${employeeId}/status`)
      .set(auth(admin.token))
      .send({ status: 'active' })

    expect(activateResponse.status).toBe(200)
    expect(activateResponse.body.data.status).toBe('active')

    const activeAccess = await request(app)
      .get('/api/v1/business/me')
      .set(auth(employeeToken))

    expect(activeAccess.status).toBe(200)
    expect(activeAccess.body.data.role).toBe('inventory_staff')

    const suspendResponse = await request(app)
      .patch(`/api/v1/employees/${employeeId}/status`)
      .set(auth(admin.token))
      .send({ status: 'suspended' })

    expect(suspendResponse.status).toBe(200)
    expect(suspendResponse.body.data.status).toBe('suspended')

    const suspendedAccess = await request(app)
      .get('/api/v1/business/me')
      .set(auth(employeeToken))

    expect(suspendedAccess.status).toBe(403)
  })

  it('allows Admin to update employee details and role', async () => {
    const owner = await createActor('owner')
    const admin = await addMember(owner.businessId, 'admin')
    const oldEmail = `employee-${new mongoose.Types.ObjectId()}@test.com`
    const newEmail = `updated-${new mongoose.Types.ObjectId()}@test.com`

    const createResponse = await request(app)
      .post('/api/v1/employees')
      .set(auth(owner.token))
      .send({
        name: 'Original Employee',
        email: oldEmail,
        password: 'StrongPass123!',
        role: 'cashier',
        status: 'active',
      })

    const employeeId = createResponse.body.data._id

    const updateResponse = await request(app)
      .patch(`/api/v1/employees/${employeeId}`)
      .set(auth(admin.token))
      .send({
        name: 'Updated Employee',
        email: newEmail,
        role: 'manager',
      })

    expect(updateResponse.status).toBe(200)
    expect(updateResponse.body.data.name).toBe('Updated Employee')
    expect(updateResponse.body.data.email).toBe(newEmail)
    expect(updateResponse.body.data.role).toBe('manager')
    expect(updateResponse.body.data.permissions).toContain(
      PERMISSIONS.REPORTS_VIEW
    )
    expect(updateResponse.body.data.permissions).not.toContain(
      PERMISSIONS.INVENTORY_DELETE
    )

    const oldLoginResponse = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: oldEmail,
        password: 'StrongPass123!',
      })

    expect(oldLoginResponse.status).toBe(401)

    const newLoginResponse = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: newEmail,
        password: 'StrongPass123!',
      })

    expect(newLoginResponse.status).toBe(200)
  })

  it('prevents modifying the Owner and prevents self role or status changes', async () => {
    const owner = await createActor('owner')
    const admin = await addMember(owner.businessId, 'admin')

    const ownerUpdate = await request(app)
      .patch(`/api/v1/employees/${owner.membershipId}`)
      .set(auth(admin.token))
      .send({ role: 'manager' })

    expect(ownerUpdate.status).toBe(403)

    const ownerStatus = await request(app)
      .patch(`/api/v1/employees/${owner.membershipId}/status`)
      .set(auth(admin.token))
      .send({ status: 'suspended' })

    expect(ownerStatus.status).toBe(403)

    const adminSelfRole = await request(app)
      .patch(`/api/v1/employees/${admin.membershipId}`)
      .set(auth(admin.token))
      .send({ role: 'manager' })

    expect(adminSelfRole.status).toBe(403)

    const adminSelfStatus = await request(app)
      .patch(`/api/v1/employees/${admin.membershipId}/status`)
      .set(auth(admin.token))
      .send({ status: 'suspended' })

    expect(adminSelfStatus.status).toBe(403)
  })

  it('prevents assigning the Owner role through employee management', async () => {
    const owner = await createActor('owner')
    const employee = await addMember(owner.businessId, 'cashier')

    const createResponse = await request(app)
      .post('/api/v1/employees')
      .set(auth(owner.token))
      .send({
        name: 'Second Owner Attempt',
        email: `owner-attempt-${new mongoose.Types.ObjectId()}@test.com`,
        password: 'StrongPass123!',
        role: 'owner',
      })

    expect(createResponse.status).toBe(400)

    const updateResponse = await request(app)
      .patch(`/api/v1/employees/${employee.membershipId}`)
      .set(auth(owner.token))
      .send({ role: 'owner' })

    expect(updateResponse.status).toBe(400)
  })

  it('allows only Owner to manage employee permissions', async () => {
    const owner = await createActor('owner')
    const target = await addMember(owner.businessId, 'manager')
    const admin = await addMember(owner.businessId, 'admin')
    const adminWithManageOverride = await addMember(
      owner.businessId,
      'admin',
      { granted: [PERMISSIONS.EMPLOYEES_MANAGE_PERMISSIONS] }
    )

    const adminResponse = await request(app)
      .patch(`/api/v1/employees/${target.membershipId}/permissions`)
      .set(auth(admin.token))
      .send({
        granted: [PERMISSIONS.REPORTS_VIEW],
        revoked: [],
      })

    expect(adminResponse.status).toBe(403)

    const overrideResponse = await request(app)
      .patch(`/api/v1/employees/${target.membershipId}/permissions`)
      .set(auth(adminWithManageOverride.token))
      .send({
        granted: [PERMISSIONS.REPORTS_VIEW],
        revoked: [],
      })

    expect(overrideResponse.status).toBe(403)

    await expect(
      updateEmployeePermissions(
        owner.businessId,
        admin.userId,
        target.membershipId,
        { granted: [], revoked: [] }
      )
    ).rejects.toBeInstanceOf(ForbiddenError)

    const ownerResponse = await request(app)
      .patch(`/api/v1/employees/${target.membershipId}/permissions`)
      .set(auth(owner.token))
      .send({
        granted: [
          PERMISSIONS.INVENTORY_DELETE,
          PERMISSIONS.REPORTS_VIEW,
        ],
        revoked: [PERMISSIONS.CUSTOMERS_VIEW],
      })

    expect(ownerResponse.status).toBe(200)
    expect(ownerResponse.body.data.permissionOverrides.granted).toEqual(
      expect.arrayContaining([
        PERMISSIONS.INVENTORY_DELETE,
        PERMISSIONS.REPORTS_VIEW,
      ])
    )
    expect(ownerResponse.body.data.permissionOverrides.revoked).toContain(
      PERMISSIONS.CUSTOMERS_VIEW
    )
    expect(ownerResponse.body.data.permissions).toContain(
      PERMISSIONS.INVENTORY_DELETE
    )
    expect(ownerResponse.body.data.permissions).not.toContain(
      PERMISSIONS.CUSTOMERS_VIEW
    )

    const meResponse = await request(app)
      .get('/api/v1/business/me')
      .set(auth(target.token))

    expect(meResponse.status).toBe(200)
    expect(meResponse.body.data.permissions).toContain(
      PERMISSIONS.INVENTORY_DELETE
    )
    expect(meResponse.body.data.permissions).not.toContain(
      PERMISSIONS.CUSTOMERS_VIEW
    )
  })

  it('enforces permission hard rules and rejects invalid override payloads', async () => {
    const owner = await createActor('owner')
    const manager = await addMember(owner.businessId, 'manager')

    const manageGrant = await request(app)
      .patch(`/api/v1/employees/${manager.membershipId}/permissions`)
      .set(auth(owner.token))
      .send({
        granted: [PERMISSIONS.EMPLOYEES_MANAGE_PERMISSIONS],
        revoked: [],
      })

    expect(manageGrant.status).toBe(400)

    const approvalGrant = await request(app)
      .patch(`/api/v1/employees/${manager.membershipId}/permissions`)
      .set(auth(owner.token))
      .send({
        granted: [PERMISSIONS.APPROVALS_APPROVE],
        revoked: [],
      })

    expect(approvalGrant.status).toBe(400)

    const overlap = await request(app)
      .patch(`/api/v1/employees/${manager.membershipId}/permissions`)
      .set(auth(owner.token))
      .send({
        granted: [PERMISSIONS.REPORTS_VIEW],
        revoked: [PERMISSIONS.REPORTS_VIEW],
      })

    expect(overlap.status).toBe(400)

    const invalidPermission = await request(app)
      .patch(`/api/v1/employees/${manager.membershipId}/permissions`)
      .set(auth(owner.token))
      .send({
        granted: ['employees.delete'],
        revoked: [],
      })

    expect(invalidPermission.status).toBe(400)

    const ownerSelf = await request(app)
      .patch(`/api/v1/employees/${owner.membershipId}/permissions`)
      .set(auth(owner.token))
      .send({
        granted: [PERMISSIONS.REPORTS_VIEW],
        revoked: [],
      })

    expect(ownerSelf.status).toBe(403)
  })

  it('links an existing account without a password and rejects duplicate memberships', async () => {
    const owner = await createActor('owner')
    const email = `existing-${new mongoose.Types.ObjectId()}@test.com`
    const existingUser = await createUser('Existing Account', email)

    const attachResponse = await request(app)
      .post('/api/v1/employees')
      .set(auth(owner.token))
      .send({
        name: 'Ignored Duplicate Name',
        email,
        role: 'cashier',
        status: 'active',
      })

    expect(attachResponse.status).toBe(201)
    expect(attachResponse.body.data.userId).toBe(
      existingUser._id.toString()
    )
    expect(attachResponse.body.data.email).toBe(email)

    const duplicateResponse = await request(app)
      .post('/api/v1/employees')
      .set(auth(owner.token))
      .send({
        name: 'Duplicate Attempt',
        email,
        role: 'manager',
        status: 'active',
      })

    expect(duplicateResponse.status).toBe(409)
  })

  it('scopes employee updates to the business and rejects duplicate account emails', async () => {
    const owner = await createActor('owner')
    const otherOwner = await createActor('owner')
    const foreignEmployee = await addMember(
      otherOwner.businessId,
      'cashier'
    )

    const foreignUpdate = await request(app)
      .patch(`/api/v1/employees/${foreignEmployee.membershipId}`)
      .set(auth(owner.token))
      .send({ name: 'Cross Business Update' })

    expect(foreignUpdate.status).toBe(404)

    const foreignStatus = await request(app)
      .patch(
        `/api/v1/employees/${foreignEmployee.membershipId}/status`
      )
      .set(auth(owner.token))
      .send({ status: 'suspended' })

    expect(foreignStatus.status).toBe(404)

    const foreignPermissions = await request(app)
      .patch(
        `/api/v1/employees/${foreignEmployee.membershipId}/permissions`
      )
      .set(auth(owner.token))
      .send({ granted: [], revoked: [] })

    expect(foreignPermissions.status).toBe(404)

    const firstEmail = `first-${new mongoose.Types.ObjectId()}@test.com`
    const secondEmail = `second-${new mongoose.Types.ObjectId()}@test.com`

    const firstCreate = await request(app)
      .post('/api/v1/employees')
      .set(auth(owner.token))
      .send({
        name: 'First Employee',
        email: firstEmail,
        password: 'StrongPass123!',
        role: 'cashier',
        status: 'active',
      })

    await request(app)
      .post('/api/v1/employees')
      .set(auth(owner.token))
      .send({
        name: 'Second Employee',
        email: secondEmail,
        password: 'StrongPass123!',
        role: 'cashier',
        status: 'active',
      })

    const duplicateEmailUpdate = await request(app)
      .patch(`/api/v1/employees/${firstCreate.body.data._id}`)
      .set(auth(owner.token))
      .send({ email: secondEmail })

    expect(duplicateEmailUpdate.status).toBe(409)
  })
})

describe('AI tool authorization', () => {
  it('defines a required permission for every AI business tool', () => {
    const toolNames = businessTools
      .map((tool) => tool.function.name)
      .sort()

    expect(toolNames).toEqual(Object.keys(TOOL_PERMISSIONS).sort())
    expect(getToolPermission('get_low_stock_products')).toBe(
      PERMISSIONS.INVENTORY_VIEW
    )
    expect(getToolPermission('get_inventory_products')).toBe(
      PERMISSIONS.INVENTORY_VIEW
    )
    expect(getToolPermission('search_customers')).toBe(
      PERMISSIONS.CUSTOMERS_VIEW
    )
    expect(getToolPermission('get_recent_orders')).toBe(
      PERMISSIONS.ORDERS_VIEW
    )
    expect(getToolPermission('get_sales_summary')).toBe(
      PERMISSIONS.REPORTS_VIEW
    )
    expect(getToolPermission('get_business_intelligence')).toBe(
      PERMISSIONS.ANALYTICS_VIEW
    )
    expect(getToolPermission('request_stock_adjustment')).toBe(
      PERMISSIONS.INVENTORY_ADJUST_STOCK
    )
    expect(getToolPermission('request_order_status_change')).toBe(
      PERMISSIONS.ORDERS_UPDATE_STATUS
    )
    expect(getToolPermission('unknown_tool')).toBeNull()
  })

  it('filters available AI tools by role defaults', () => {
    const namesFor = (role: Role) =>
      getAuthorizedBusinessTools(ROLE_PERMISSIONS[role])
        .map((tool) => tool.function.name)
        .sort()

    expect(namesFor('owner')).toEqual(
      [
        'get_business_intelligence',
        'get_inventory_products',
        'get_low_stock_products',
        'get_recent_orders',
        'get_sales_summary',
        'request_order_status_change',
        'request_stock_adjustment',
        'search_customers',
      ]
    )
    expect(namesFor('admin')).toEqual(namesFor('owner'))
    expect(namesFor('manager')).toEqual(namesFor('owner'))
    expect(namesFor('inventory_staff')).toEqual(
      [
        'get_inventory_products',
        'get_low_stock_products',
        'request_stock_adjustment',
      ]
    )
    expect(namesFor('cashier')).toEqual(
      ['get_recent_orders', 'search_customers']
    )
  })

  it('allows authorized read tools and scopes data to the active business', async () => {
    const owner = await createActor('owner')
    const otherOwner = await createActor('owner')

    const product = await createProduct(owner.businessId, {
      name: 'Scoped Galaxy',
      quantity: 1,
      lowStockThreshold: 5,
    })
    const foreignProduct = await createProduct(otherOwner.businessId, {
      name: 'Foreign Galaxy',
      quantity: 1,
      lowStockThreshold: 5,
    })

    const customer = await createCustomer(owner.businessId)
    const foreignCustomer = await createCustomer(otherOwner.businessId)

    const order = await createOrder(
      owner.businessId,
      customer._id,
      product
    )
    const foreignOrder = await createOrder(
      otherOwner.businessId,
      foreignCustomer._id,
      foreignProduct
    )

    const inventoryResult = await executeBusinessTool(
      'get_inventory_products',
      JSON.stringify({ search: 'Galaxy', limit: 100 }),
      owner.businessId,
      owner.userId
    ) as { count: number; products: Array<{ name: string }> }

    expect(inventoryResult.count).toBe(1)
    expect(inventoryResult.products.map((item) => item.name)).toEqual([
      'Scoped Galaxy',
    ])

    const lowStockResult = await executeBusinessTool(
      'get_low_stock_products',
      '{}',
      owner.businessId,
      owner.userId
    ) as { count: number; products: Array<{ name: string }> }

    expect(lowStockResult.count).toBe(1)
    expect(lowStockResult.products[0]?.name).toBe('Scoped Galaxy')

    const customerResult = await executeBusinessTool(
      'search_customers',
      JSON.stringify({ search: 'Kasun' }),
      owner.businessId,
      owner.userId
    ) as { count: number; customers: Array<{ email: string }> }

    expect(customerResult.count).toBe(1)
    expect(customerResult.customers[0]?.email).toBe(customer.email)

    const ordersResult = await executeBusinessTool(
      'get_recent_orders',
      JSON.stringify({ limit: 20 }),
      owner.businessId,
      owner.userId
    ) as { count: number; orders: Array<{ orderNumber: string }> }

    expect(ordersResult.count).toBe(1)
    expect(ordersResult.orders[0]?.orderNumber).toBe(order.orderNumber)
    expect(ordersResult.orders[0]?.orderNumber).not.toBe(
      foreignOrder.orderNumber
    )

    const salesResult = await executeBusinessTool(
      'get_sales_summary',
      '{}',
      owner.businessId,
      owner.userId
    ) as { currency: string; totalRevenue: number }

    expect(salesResult.currency).toBe('LKR')
    expect(salesResult.totalRevenue).toBe(0)
  })

  it('enforces role permissions before AI read tools execute', async () => {
    const cashier = await createActor('cashier')
    const product = await createProduct(cashier.businessId)
    const customer = await createCustomer(cashier.businessId)
    await createOrder(cashier.businessId, customer._id, product)

    const ordersResult = await executeBusinessTool(
      'get_recent_orders',
      JSON.stringify({ limit: 5 }),
      cashier.businessId,
      cashier.userId
    )

    expect(ordersResult).toMatchObject({ count: 1 })

    const customersResult = await executeBusinessTool(
      'search_customers',
      JSON.stringify({ search: 'Kasun' }),
      cashier.businessId,
      cashier.userId
    )

    expect(customersResult).toMatchObject({ count: 1 })

    await expect(
      executeBusinessTool(
        'get_inventory_products',
        '{}',
        cashier.businessId,
        cashier.userId
      )
    ).rejects.toMatchObject({
      name: 'AIToolPermissionError',
      code: AI_TOOL_PERMISSION_DENIED,
      toolName: 'get_inventory_products',
      requiredPermission: PERMISSIONS.INVENTORY_VIEW,
    })

    await expect(
      executeBusinessTool(
        'get_sales_summary',
        '{}',
        cashier.businessId,
        cashier.userId
      )
    ).rejects.toBeInstanceOf(AIToolPermissionError)

    const inventoryStaff = await createActor('inventory_staff')
    await createProduct(inventoryStaff.businessId, {
      name: 'Staff Product',
      quantity: 1,
      lowStockThreshold: 5,
    })

    const lowStockResult = await executeBusinessTool(
      'get_low_stock_products',
      '{}',
      inventoryStaff.businessId,
      inventoryStaff.userId
    )

    expect(lowStockResult).toMatchObject({ count: 1 })

    await expect(
      executeBusinessTool(
        'search_customers',
        JSON.stringify({ search: 'Kasun' }),
        inventoryStaff.businessId,
        inventoryStaff.userId
      )
    ).rejects.toMatchObject({
      requiredPermission: PERMISSIONS.CUSTOMERS_VIEW,
    })

    await expect(
      executeBusinessTool(
        'get_recent_orders',
        JSON.stringify({ limit: 5 }),
        inventoryStaff.businessId,
        inventoryStaff.userId
      )
    ).rejects.toMatchObject({
      requiredPermission: PERMISSIONS.ORDERS_VIEW,
    })
  })

  it('respects custom permission grants and revocations for AI tools', async () => {
    const cashierWithReports = await createActor('cashier', {
      granted: [PERMISSIONS.REPORTS_VIEW],
    })
    const salesResult = await executeBusinessTool(
      'get_sales_summary',
      '{}',
      cashierWithReports.businessId,
      cashierWithReports.userId
    )

    expect(salesResult).toMatchObject({ currency: 'LKR' })

    const cashierWithInventory = await createActor('cashier', {
      granted: [PERMISSIONS.INVENTORY_VIEW],
    })
    const inventoryResult = await executeBusinessTool(
      'get_inventory_products',
      '{}',
      cashierWithInventory.businessId,
      cashierWithInventory.userId
    )

    expect(inventoryResult).toMatchObject({ count: 0 })

    const managerWithoutReports = await createActor('manager', {
      revoked: [PERMISSIONS.REPORTS_VIEW],
    })

    await expect(
      executeBusinessTool(
        'get_sales_summary',
        '{}',
        managerWithoutReports.businessId,
        managerWithoutReports.userId
      )
    ).rejects.toMatchObject({
      requiredPermission: PERMISSIONS.REPORTS_VIEW,
    })

    const staffWithoutInventory = await createActor(
      'inventory_staff',
      { revoked: [PERMISSIONS.INVENTORY_VIEW] }
    )

    await expect(
      executeBusinessTool(
        'get_inventory_products',
        '{}',
        staffWithoutInventory.businessId,
        staffWithoutInventory.userId
      )
    ).rejects.toMatchObject({
      requiredPermission: PERMISSIONS.INVENTORY_VIEW,
    })

    const staffWithCustomers = await createActor('inventory_staff', {
      granted: [PERMISSIONS.CUSTOMERS_VIEW],
    })
    const customersResult = await executeBusinessTool(
      'search_customers',
      JSON.stringify({ search: 'Kasun' }),
      staffWithCustomers.businessId,
      staffWithCustomers.userId
    )

    expect(customersResult).toMatchObject({ count: 0 })
  })

  it('requires an active membership and blocks cross-business execution', async () => {
    const owner = await createActor('owner')
    const otherOwner = await createActor('owner')

    await expect(
      executeBusinessTool(
        'get_inventory_products',
        '{}',
        otherOwner.businessId,
        owner.userId
      )
    ).rejects.toMatchObject({
      name: 'AIToolPermissionError',
      code: AI_TOOL_PERMISSION_DENIED,
    })

    const cashier = await createActor('cashier')

    await Membership.updateOne(
      { _id: cashier.membershipId },
      { status: 'suspended' }
    )

    await expect(
      executeBusinessTool(
        'get_recent_orders',
        JSON.stringify({ limit: 5 }),
        cashier.businessId,
        cashier.userId
      )
    ).rejects.toMatchObject({
      code: AI_TOOL_PERMISSION_DENIED,
    })

    await Membership.updateOne(
      { _id: cashier.membershipId },
      { status: 'invited' }
    )

    await expect(
      executeBusinessTool(
        'search_customers',
        JSON.stringify({ search: 'Kasun' }),
        cashier.businessId,
        cashier.userId
      )
    ).rejects.toMatchObject({
      code: AI_TOOL_PERMISSION_DENIED,
    })
  })

  it('protects approval-request tools and never executes the underlying change', async () => {
    const cashier = await createActor('cashier')
    const product = await createProduct(cashier.businessId, {
      name: 'Approval Phone',
      quantity: 10,
    })

    await expect(
      executeBusinessTool(
        'request_stock_adjustment',
        JSON.stringify({
          productName: 'Approval Phone',
          adjustment: 2,
        }),
        cashier.businessId,
        cashier.userId
      )
    ).rejects.toMatchObject({
      requiredPermission: PERMISSIONS.INVENTORY_ADJUST_STOCK,
    })

    await expect(
      executeBusinessTool(
        'request_order_status_change',
        JSON.stringify({
          orderId: new mongoose.Types.ObjectId().toString(),
          targetStatus: 'confirmed',
        }),
        cashier.businessId,
        cashier.userId
      )
    ).rejects.toMatchObject({
      requiredPermission: PERMISSIONS.ORDERS_UPDATE_STATUS,
    })

    expect(
      await Approval.countDocuments({ businessId: cashier.businessId })
    ).toBe(0)

    const inventoryStaff = await addMember(
      cashier.businessId,
      'inventory_staff'
    )

    const stockResult = await executeBusinessTool(
      'request_stock_adjustment',
      JSON.stringify({
        productName: 'Approval Phone',
        adjustment: 2,
      }),
      cashier.businessId,
      inventoryStaff.userId
    ) as { success: boolean; status: string; approvalId: string }

    expect(stockResult).toMatchObject({
      success: true,
      status: 'pending',
    })

    const stockApproval = await Approval.findById(
      stockResult.approvalId
    )
    expect(stockApproval?.businessId.toString()).toBe(
      cashier.businessId
    )
    expect(stockApproval?.requestedBy.toString()).toBe(
      inventoryStaff.userId
    )
    expect(stockApproval?.type).toBe('inventory_stock_adjustment')

    const unchangedProduct = await Product.findById(product._id)
    expect(unchangedProduct?.quantity).toBe(10)

    const customer = await createCustomer(cashier.businessId)
    const order = await createOrder(
      cashier.businessId,
      customer._id,
      product
    )

    await expect(
      executeBusinessTool(
        'request_order_status_change',
        JSON.stringify({
          orderId: order._id.toString(),
          targetStatus: 'confirmed',
        }),
        inventoryStaff.businessId,
        inventoryStaff.userId
      )
    ).rejects.toMatchObject({
      requiredPermission: PERMISSIONS.ORDERS_UPDATE_STATUS,
    })

    const manager = await addMember(cashier.businessId, 'manager')

    const orderResult = await executeBusinessTool(
      'request_order_status_change',
      JSON.stringify({
        orderId: order._id.toString(),
        targetStatus: 'confirmed',
      }),
      manager.businessId,
      manager.userId
    ) as {
      success: boolean
      status: string
      currentStatus: string
      proposedStatus: string
    }

    expect(orderResult).toMatchObject({
      success: true,
      status: 'pending',
      currentStatus: 'pending',
      proposedStatus: 'confirmed',
    })

    const unchangedOrder = await Order.findById(order._id)
    expect(unchangedOrder?.status).toBe('pending')
  })

  it('prevents approval-request tools from touching another business records', async () => {
    const owner = await createActor('owner')
    const otherOwner = await createActor('owner')

    const otherProduct = await createProduct(otherOwner.businessId, {
      name: 'Foreign Approval Product',
    })
    const otherCustomer = await createCustomer(otherOwner.businessId)
    const otherOrder = await createOrder(
      otherOwner.businessId,
      otherCustomer._id,
      otherProduct
    )

    await expect(
      executeBusinessTool(
        'request_stock_adjustment',
        JSON.stringify({
          productName: 'Foreign Approval Product',
          adjustment: 1,
        }),
        owner.businessId,
        owner.userId
      )
    ).rejects.toThrow('was not found')

    await expect(
      executeBusinessTool(
        'request_order_status_change',
        JSON.stringify({
          orderId: otherOrder._id.toString(),
          targetStatus: 'confirmed',
        }),
        owner.businessId,
        owner.userId
      )
    ).rejects.toThrow('Order not found in this business')

    expect(
      await Approval.countDocuments({ businessId: owner.businessId })
    ).toBe(0)
    expect(
      await Approval.countDocuments({ businessId: otherOwner.businessId })
    ).toBe(0)
  })

  it('rejects unknown tools before parsing arguments or executing', async () => {
    const owner = await createActor('owner')

    await expect(
      executeBusinessTool(
        'delete_all_data',
        '{}',
        owner.businessId,
        owner.userId
      )
    ).rejects.toThrow('Unknown business tool: delete_all_data')
  })
})

describe('AI chat authorization and activity audit', () => {
  it('blocks unauthorized financial analytics attempts through chat and logs the denial', async () => {
    const cashier = await createActor('cashier')

    mockGroqToolCall(
      'get_sales_summary',
      {},
      'I cannot help with that.'
    )

    const response = await request(app)
      .post('/api/v1/ai/chat')
      .set(auth(cashier.token))
      .send({
        message:
          "Show me the business's complete financial analytics.",
      })

    expect(response.status).toBe(200)
    expect(response.body.data.response).toContain('Permission denied')
    expect(response.body.data.response).toContain(
      PERMISSIONS.REPORTS_VIEW
    )
    expect(groqCreateMock).toHaveBeenCalledTimes(2)

    const firstRequest = groqCreateMock.mock.calls[0]?.[0] as {
      tools: Array<{ function: { name: string } }>
    }
    const offeredTools = firstRequest.tools.map(
      (tool) => tool.function.name
    )

    expect(offeredTools).not.toContain('get_sales_summary')
    expect(offeredTools).not.toContain('get_inventory_products')
    expect(offeredTools).toContain('get_recent_orders')
    expect(offeredTools).toContain('search_customers')

    const secondRequest = groqCreateMock.mock.calls[1]?.[0] as {
      messages: Array<{ role: string; content?: string }>
    }
    const toolMessage = secondRequest.messages.find(
      (item) => item.role === 'tool'
    )

    expect(typeof toolMessage?.content).toBe('string')
    expect(JSON.parse(toolMessage?.content as string)).toMatchObject({
      success: false,
      code: AI_TOOL_PERMISSION_DENIED,
      requiredPermission: PERMISSIONS.REPORTS_VIEW,
    })

    const activity = await AIActivity.findOne({
      businessId: cashier.businessId,
      action: 'get_sales_summary',
    })

    expect(activity).not.toBeNull()
    expect(activity?.userId.toString()).toBe(cashier.userId)
    expect(activity?.status).toBe('failed')
    expect(activity?.requiredPermission).toBe(
      PERMISSIONS.REPORTS_VIEW
    )
    expect(activity?.errorCode).toBe(AI_TOOL_PERMISSION_DENIED)
    expect(activity?.description).toContain('Permission denied')
    expect(activity?.description).toContain(
      PERMISSIONS.REPORTS_VIEW
    )
  })

  it('filters tools for the caller and logs successful AI activity', async () => {
    const inventoryStaff = await createActor('inventory_staff')
    const otherOwner = await createActor('owner')

    await createProduct(inventoryStaff.businessId, {
      name: 'AI Inventory Phone',
    })
    await createProduct(otherOwner.businessId, {
      name: 'Foreign AI Phone',
    })

    mockGroqToolCall(
      'get_inventory_products',
      { limit: 10 },
      'Here are the products.'
    )

    const response = await request(app)
      .post('/api/v1/ai/chat')
      .set(auth(inventoryStaff.token))
      .send({ message: 'List my products.' })

    expect(response.status).toBe(200)
    expect(response.body.data.response).toBe('Here are the products.')

    const firstRequest = groqCreateMock.mock.calls[0]?.[0] as {
      tools: Array<{ function: { name: string } }>
    }
    const offeredTools = firstRequest.tools.map(
      (tool) => tool.function.name
    )

    expect(offeredTools).toContain('get_inventory_products')
    expect(offeredTools).toContain('request_stock_adjustment')
    expect(offeredTools).not.toContain('get_sales_summary')
    expect(offeredTools).not.toContain('search_customers')
    expect(offeredTools).not.toContain('get_recent_orders')

    const activity = await AIActivity.findOne({
      businessId: inventoryStaff.businessId,
      action: 'get_inventory_products',
    })

    expect(activity).not.toBeNull()
    expect(activity?.userId.toString()).toBe(inventoryStaff.userId)
    expect(activity?.status).toBe('success')
    expect(activity?.requiredPermission).toBe(
      PERMISSIONS.INVENTORY_VIEW
    )
    expect(activity?.errorCode).toBeNull()
    expect(activity?.description).toContain(
      'Retrieved 1 inventory products.'
    )
    expect(
      await AIActivity.countDocuments({
        businessId: otherOwner.businessId,
      })
    ).toBe(0)
  })

  it('logs pending approval-request activity without changing stock', async () => {
    const inventoryStaff = await createActor('inventory_staff')
    const product = await createProduct(inventoryStaff.businessId, {
      name: 'Approval Log Phone',
      quantity: 8,
    })

    mockGroqToolCall(
      'request_stock_adjustment',
      {
        productName: product.name,
        adjustment: 3,
      },
      'Approval request created. Stock is unchanged.'
    )

    const response = await request(app)
      .post('/api/v1/ai/chat')
      .set(auth(inventoryStaff.token))
      .send({ message: 'Increase stock for Approval Log Phone by 3.' })

    expect(response.status).toBe(200)
    expect(response.body.data.response).toBe(
      'Approval request created. Stock is unchanged.'
    )

    const activity = await AIActivity.findOne({
      businessId: inventoryStaff.businessId,
      action: 'request_stock_adjustment',
    })

    expect(activity).not.toBeNull()
    expect(activity?.status).toBe('pending')
    expect(activity?.requiredPermission).toBe(
      PERMISSIONS.INVENTORY_ADJUST_STOCK
    )
    expect(activity?.errorCode).toBeNull()
    expect(activity?.description).toBe(
      'Created a stock adjustment approval request.'
    )

    const approval = await Approval.findOne({
      businessId: inventoryStaff.businessId,
    })

    expect(approval).not.toBeNull()
    expect(approval?.requestedBy.toString()).toBe(
      inventoryStaff.userId
    )
    expect(approval?.status).toBe('pending')

    const unchangedProduct = await Product.findById(product._id)
    expect(unchangedProduct?.quantity).toBe(8)
  })

  it('scopes AI activity history to the business and requires dashboard access', async () => {
    const owner = await createActor('owner')
    const otherOwner = await createActor('owner')

    await AIActivity.create({
      businessId: owner.businessId,
      userId: owner.userId,
      action: 'get_inventory_products',
      description: 'Owner activity',
      status: 'success',
    })
    await AIActivity.create({
      businessId: otherOwner.businessId,
      userId: otherOwner.userId,
      action: 'get_recent_orders',
      description: 'Other business activity',
      status: 'success',
    })

    const response = await request(app)
      .get('/api/v1/ai/activity')
      .set(auth(owner.token))

    expect(response.status).toBe(200)
    expect(response.body.count).toBe(1)
    expect(response.body.data[0]).toMatchObject({
      userId: owner.userId,
      action: 'get_inventory_products',
      description: 'Owner activity',
      status: 'success',
    })

    const cashierWithoutDashboard = await createActor('cashier', {
      revoked: [PERMISSIONS.DASHBOARD_VIEW],
    })

    const blockedResponse = await request(app)
      .get('/api/v1/ai/activity')
      .set(auth(cashierWithoutDashboard.token))

    expect(blockedResponse.status).toBe(403)
  })
})

describe('Business data isolation', () => {
  it('does not return another business products', async () => {
    const actor = await createActor('owner')
    const otherBusinessActor = await createActor('owner')

    await createProduct(actor.businessId, {
      name: 'My Business Product',
    })

    await createProduct(otherBusinessActor.businessId, {
      name: 'Other Business Product',
    })

    const response = await request(app)
      .get('/api/v1/inventory')
      .set(auth(actor.token))

    expect(response.status).toBe(200)
    expect(response.body.count).toBe(1)
    expect(response.body.data[0].name).toBe('My Business Product')
  })

  it('does not allow accessing another business product by ID', async () => {
    const actor = await createActor('owner')
    const otherBusinessActor = await createActor('owner')

    const foreignProduct = await createProduct(
      otherBusinessActor.businessId
    )

    const response = await request(app)
      .put(`/api/v1/inventory/${foreignProduct._id}`)
      .set(auth(actor.token))
      .send({ name: 'Unauthorized modification' })

    expect(response.status).toBe(404)

    const unchangedProduct = await Product.findById(
      foreignProduct._id
    )

    expect(unchangedProduct?.name).toBe('Samsung Galaxy S25')
  })

  it('does not allow accessing another business order payments', async () => {
    const actor = await createActor('owner')
    const otherBusinessActor = await createActor('owner')

    const customer = await createCustomer(
      otherBusinessActor.businessId
    )

    const product = await createProduct(
      otherBusinessActor.businessId
    )

    const foreignOrder = await createOrder(
      otherBusinessActor.businessId,
      customer._id,
      product
    )

    const response = await request(app)
      .get(`/api/v1/orders/${foreignOrder._id}/payments`)
      .set(auth(actor.token))

    expect(response.status).toBe(404)
  })
})
