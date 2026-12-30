import {
  beforeAll,
  afterAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest'
import request from 'supertest'
import mongoose from 'mongoose'
import { MongoMemoryReplSet } from 'mongodb-memory-server'

import app from '../src/app'
import { generateAccessToken } from '../src/utils/token'
import {
  PERMISSIONS,
  ROLE_PERMISSIONS,
  type Permission,
  type Role,
} from '../src/config/permissions'

import User from '../src/models/User'
import Business from '../src/models/Business'
import Membership from '../src/models/Membership'
import Product from '../src/models/Product'
import Customer from '../src/models/Customer'
import Order from '../src/models/Order'
import Approval from '../src/models/Approval'
import AIActivity from '../src/models/AIActivity'
import AITask from '../src/models/AITask'
import AITaskExecution from '../src/models/AITaskExecution'
import BusinessMemory from '../src/models/BusinessMemory'
import BusinessAlert from '../src/models/BusinessAlert'
import StockMovement from '../src/models/StockMovement'
import AutomationEvent from '../src/models/AutomationEvent'

import * as ordersService from '../src/modules/orders/orders.service'
import {
  approveAndExecuteRequest,
  rejectApprovalRequest,
} from '../src/modules/approvals/approvals.service'
import {
  buildDeterministicPlan,
  validatePlan,
} from '../src/modules/ai/planning/planning.service'
import {
  buildAgentContext,
  createAgentTask,
  getAgentTask,
  listAgentTasks,
} from '../src/modules/ai/agent/agent.service'
import {
  cancelTask,
  executeTask,
  resumeTask,
  TaskExecutionError,
} from '../src/modules/ai/execution/execution.service'
import {
  ExecutionGuard,
  ExecutionGuardError,
} from '../src/modules/ai/execution/execution.guard'
import { getExecutionLimits } from '../src/modules/ai/agent/agent.types'
import { getToolMetadata } from '../src/modules/ai/tools/toolRegistry'
import { businessTools } from '../src/modules/ai/tools'
import {
  ALERT_PERMISSIONS,
  getAlertsForActor,
  runMonitoringForBusiness,
} from '../src/modules/ai/monitoring/monitoring.service'
import {
  getMonitoringIntervalMs,
  startMonitoringScheduler,
  stopMonitoringScheduler,
} from '../src/modules/ai/monitoring/monitoring.scheduler'
import {
  confirmBusinessMemory,
  deleteBusinessMemory,
  getConfirmedMemoryContext,
  listBusinessMemory,
  upsertBusinessMemory,
} from '../src/modules/ai/memory/businessMemory.service'
import type { AgentExecutionContext } from '../src/modules/ai/agent/agent.types'

let replSet: MongoMemoryReplSet

const oid = () => new mongoose.Types.ObjectId().toString()

interface Actor {
  userId: string
  businessId: string
  token: string
  role: Role
  ownerId: string
}

const createActor = async (
  role: Role,
  overrides?: { granted?: Permission[]; revoked?: Permission[] }
): Promise<Actor> => {
  const owner = await User.create({
    name: 'Test Owner',
    email: `owner-${oid()}@test.com`,
    passwordHash: 'test-password-hash',
  })

  const business = await Business.create({
    name: `Test Electronics ${oid()}`,
    businessType: 'electronics_retail',
    ownerId: owner._id,
  })

  const actor =
    role === 'owner'
      ? owner
      : await User.create({
          name: `Test ${role}`,
          email: `${role}-${oid()}@test.com`,
          passwordHash: 'test-password-hash',
        })

  await Membership.create({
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
    ownerId: owner._id.toString(),
  }
}

const createMember = async (businessId: string, role: Role) => {
  const user = await User.create({
    name: `Member ${role}`,
    email: `${role}-${oid()}@test.com`,
    passwordHash: 'test-password-hash',
  })

  await Membership.create({
    userId: user._id,
    businessId,
    role,
    status: 'active',
  })

  return {
    userId: user._id.toString(),
    token: generateAccessToken(user._id.toString()),
  }
}

const createProduct = async (
  businessId: string,
  overrides: Record<string, unknown> = {}
) =>
  Product.create({
    businessId,
    name: 'Test Product',
    sku: `SKU-${oid()}`,
    category: 'General',
    purchasePrice: 100,
    sellingPrice: 150,
    quantity: 10,
    lowStockThreshold: 5,
    ...overrides,
  })

const createCustomer = async (businessId: string) =>
  Customer.create({
    businessId,
    name: 'Test Customer',
    email: `customer-${oid()}@test.com`,
    phone: '0771234567',
  })

const createOrder = async (
  businessId: string,
  userId: string,
  options: { quantity?: number; productName?: string } = {}
) => {
  const product = await createProduct(businessId, {
    name: options.productName ?? 'Order Product',
    quantity: 50,
    lowStockThreshold: 1,
  })
  const customer = await createCustomer(businessId)

  return ordersService.createOrder(
    businessId,
    {
      customerId: customer._id.toString(),
      items: [
        { productId: product._id.toString(), quantity: options.quantity ?? 1 },
      ],
    },
    userId
  )
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` })

const createSimpleTaskDoc = async (input: {
  businessId: string
  userId: string
  status?: string
  plan: Array<Record<string, unknown>>
  limits?: Record<string, unknown>
}) =>
  AITask.create({
    businessId: input.businessId,
    userId: input.userId,
    request: 'Synthetic task',
    goal: 'Synthetic task',
    status: input.status ?? 'pending',
    plan: input.plan,
    limits: input.limits ?? getExecutionLimits(),
  })

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({
    binary: { version: '6.0.14' },
    replSet: { count: 1 },
  })

  await mongoose.connect(replSet.getUri())
})

beforeEach(async () => {
  await Promise.all([
    AITaskExecution.deleteMany({}),
    AITask.deleteMany({}),
    BusinessMemory.deleteMany({}),
    BusinessAlert.deleteMany({}),
    AIActivity.deleteMany({}),
    Approval.deleteMany({}),
    AutomationEvent.deleteMany({}),
    StockMovement.deleteMany({}),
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

describe('7.1 Central AI agent architecture', () => {
  it('builds a shared execution context with permissions and configurable limits', async () => {
    const owner = await createActor('owner')

    const context = await buildAgentContext(
      owner.businessId,
      owner.userId,
      { maxSteps: 3, maxToolCalls: 2, maxDurationMs: 1000, maxRetries: 0 }
    )

    expect(context.businessId).toBe(owner.businessId)
    expect(context.userId).toBe(owner.userId)
    expect(context.role).toBe('owner')
    expect(context.permissions).toContain(PERMISSIONS.REPORTS_VIEW)
    expect(context.limits).toEqual({
      maxSteps: 3,
      maxToolCalls: 2,
      maxDurationMs: 1000,
      maxRetries: 0,
    })

    const defaults = getExecutionLimits()
    expect(defaults.maxSteps).toBeGreaterThan(0)
    expect(defaults.maxToolCalls).toBeGreaterThan(0)
    expect(defaults.maxDurationMs).toBeGreaterThan(0)
  })

  it('maps every registered tool to a capability, risk and execution policy', () => {
    for (const tool of businessTools) {
      const metadata = getToolMetadata(tool.function.name)
      expect(metadata).not.toBeNull()
      expect(metadata?.capability).toBeTruthy()
      expect(metadata?.kind).toMatch(/read|prepare_approval/)
      expect(metadata?.risk).toMatch(/low|medium|high/)
    }

    expect(getToolMetadata('request_stock_adjustment')).toMatchObject({
      capability: 'inventory',
      kind: 'prepare_approval',
      policy: 'prepare_approval',
      readOnly: false,
    })
    expect(getToolMetadata('get_sales_summary')).toMatchObject({
      readOnly: true,
      policy: 'execute_if_authorized',
    })
    expect(getToolMetadata('unknown_tool')).toBeNull()
  })
})

describe('7.2 Multi-step planning engine', () => {
  it('rejects plans that reference unknown tools', async () => {
    const owner = await createActor('owner')
    const context = await buildAgentContext(owner.businessId, owner.userId)

    const result = validatePlan(
      {
        goal: 'Bad plan',
        steps: [
          {
            stepId: 'bad',
            title: 'Call unknown tool',
            toolName: 'delete_everything',
            arguments: {},
            dependsOn: [],
          },
        ],
      },
      context
    )

    expect(result.valid).toBe(false)
    expect(result.issues.map((issue) => issue.code)).toContain(
      'UNKNOWN_TOOL'
    )
  })

  it('detects unauthorized steps and invalid tool arguments', async () => {
    const cashier = await createActor('cashier')
    const cashierContext = await buildAgentContext(
      cashier.businessId,
      cashier.userId
    )

    const unauthorized = validatePlan(
      {
        goal: 'Financial data',
        steps: [
          {
            stepId: 'sales',
            title: 'Read sales',
            toolName: 'get_sales_summary',
            arguments: {},
            dependsOn: [],
          },
        ],
      },
      cashierContext
    )

    expect(unauthorized.valid).toBe(false)
    expect(
      unauthorized.issues.some(
        (issue) =>
          issue.code === 'UNAUTHORIZED_TOOL' &&
          issue.message.includes(PERMISSIONS.REPORTS_VIEW)
      )
    ).toBe(true)

    const owner = await createActor('owner')
    const ownerContext = await buildAgentContext(
      owner.businessId,
      owner.userId
    )

    const invalidArgs = validatePlan(
      {
        goal: 'Order change',
        steps: [
          {
            stepId: 'change',
            title: 'Change order status',
            toolName: 'request_order_status_change',
            arguments: {
              orderId: 'not-an-object-id',
              targetStatus: 'confirmed',
            },
            dependsOn: [],
          },
        ],
      },
      ownerContext
    )

    expect(invalidArgs.valid).toBe(false)
    expect(invalidArgs.issues.map((issue) => issue.code)).toContain(
      'INVALID_ARGUMENTS'
    )
  })

  it('detects dependency cycles and missing forEach dependencies', async () => {
    const owner = await createActor('owner')
    const context = await buildAgentContext(owner.businessId, owner.userId)

    const cyclic = validatePlan(
      {
        goal: 'Cycle',
        steps: [
          {
            stepId: 'a',
            title: 'Step A',
            toolName: 'get_sales_summary',
            arguments: {},
            dependsOn: ['b'],
          },
          {
            stepId: 'b',
            title: 'Step B',
            toolName: 'get_sales_summary',
            arguments: {},
            dependsOn: ['a'],
          },
        ],
      },
      context
    )

    expect(cyclic.valid).toBe(false)
    expect(cyclic.issues.map((issue) => issue.code)).toContain(
      'DEPENDENCY_CYCLE'
    )

    const missingForEachDep = validatePlan(
      {
        goal: 'Fan out without dependency',
        steps: [
          {
            stepId: 'low',
            title: 'Low stock',
            toolName: 'get_low_stock_products',
            arguments: {},
            dependsOn: [],
          },
          {
            stepId: 'adjust',
            title: 'Adjust',
            toolName: 'request_stock_adjustment',
            arguments: {
              productName: '{{item.name}}',
              adjustment: 1,
            },
            forEach: { from: 'low.products', as: 'item' },
            dependsOn: [],
          },
        ],
      },
      context
    )

    expect(missingForEachDep.valid).toBe(false)
    expect(
      missingForEachDep.issues.map((issue) => issue.code)
    ).toContain('MISSING_FOREACH_DEPENDENCY')
  })

  it('enforces the configured maximum number of steps', async () => {
    const owner = await createActor('owner')
    const context = await buildAgentContext(
      owner.businessId,
      owner.userId,
      { maxSteps: 1 }
    )

    const result = validatePlan(
      {
        goal: 'Too many steps',
        steps: [
          {
            stepId: 'one',
            title: 'One',
            toolName: 'get_sales_summary',
            arguments: {},
            dependsOn: [],
          },
          {
            stepId: 'two',
            title: 'Two',
            toolName: 'get_recent_orders',
            arguments: { limit: 5 },
            dependsOn: [],
          },
        ],
      },
      context
    )

    expect(result.valid).toBe(false)
    expect(result.issues.map((issue) => issue.code)).toContain(
      'STEP_LIMIT_EXCEEDED'
    )
  })

  it('builds a deterministic low-stock plan and only adds adjustments when permitted', async () => {
    const staff = await createActor('inventory_staff')
    const context = await buildAgentContext(
      staff.businessId,
      staff.userId
    )

    const plan = buildDeterministicPlan(
      'Analyze our inventory, identify products running low and prepare stock adjustment requests.',
      context
    )

    expect(plan?.steps.map((step) => step.toolName)).toEqual([
      'get_low_stock_products',
      'request_stock_adjustment',
    ])
    expect(plan?.steps[1].forEach).toEqual({
      from: 'low_stock.products',
      as: 'item',
    })

    const noAdjust = await createActor('inventory_staff', {
      revoked: [PERMISSIONS.INVENTORY_ADJUST_STOCK],
    })
    const noAdjustContext = await buildAgentContext(
      noAdjust.businessId,
      noAdjust.userId
    )
    const readOnlyPlan = buildDeterministicPlan(
      'Identify products running low and prepare stock adjustment requests.',
      noAdjustContext
    )

    expect(readOnlyPlan?.steps.map((step) => step.toolName)).toEqual([
      'get_low_stock_products',
    ])
  })

  it('keeps explicitly read-only inventory requests read-only', async () => {
    const staff = await createActor('inventory_staff')
    const context = await buildAgentContext(
      staff.businessId,
      staff.userId
    )

    const plan = buildDeterministicPlan(
      'Perform a read-only inventory analysis. Identify low-stock products. Provide recommendations as plain text only. You must not create stock adjustment requests, approval requests, or modify any business data. Use read-only tools exclusively.',
      context
    )

    expect(plan?.steps.map((step) => step.toolName)).toEqual([
      'get_low_stock_products',
    ])
  })

  it('still prepares stock adjustment requests when explicitly requested', async () => {
    const staff = await createActor('inventory_staff')
    const context = await buildAgentContext(
      staff.businessId,
      staff.userId
    )

    const plan = buildDeterministicPlan(
      'Identify low-stock products and prepare stock adjustment requests for approval.',
      context
    )

    expect(plan?.steps.map((step) => step.toolName)).toEqual([
      'get_low_stock_products',
      'request_stock_adjustment',
    ])
  })

  it('prepares stock adjustment requests when explicitly requested for approval', async () => {
    const owner = await createActor('owner')

    const context = await buildAgentContext(
      owner.businessId,
      owner.userId
    )

    const plan = buildDeterministicPlan(
      'Analyze low-stock products. Prepare a stock adjustment request to increase quantity by 2 units. Do not execute the adjustment automatically. Submit it for human approval.',
      context
    )

    expect(plan?.steps.map((step) => step.toolName)).toEqual([
      'get_low_stock_products',
      'request_stock_adjustment',
    ])

    expect(plan?.steps[1].forEach).toEqual({
      from: 'low_stock.products',
      as: 'item',
    })
  })

  it('does not create adjustment requests when the employee lacks permission', async () => {
    const staff = await createActor('inventory_staff', {
      revoked: [PERMISSIONS.INVENTORY_ADJUST_STOCK],
    })

    const context = await buildAgentContext(
      staff.businessId,
      staff.userId
    )

    const plan = buildDeterministicPlan(
      'Identify low-stock products and prepare stock adjustment requests.',
      context
    )

    expect(plan?.steps.map((step) => step.toolName)).toEqual([
      'get_low_stock_products',
    ])
  })
})

describe('7.3 Autonomous tool execution engine', () => {
  it('executes a multi-step plan, fans out approval requests and records audit data', async () => {
    const staff = await createActor('inventory_staff')
    await createProduct(staff.businessId, {
      name: 'Low Phone',
      quantity: 2,
      lowStockThreshold: 5,
    })
    await createProduct(staff.businessId, {
      name: 'Low Cable',
      quantity: 1,
      lowStockThreshold: 4,
    })
    await createProduct(staff.businessId, {
      name: 'Healthy Laptop',
      quantity: 20,
      lowStockThreshold: 5,
    })

    const task = await createAgentTask({
      request:
        'Analyze low-stock products and prepare replenishment requests.',
      businessId: staff.businessId,
      userId: staff.userId,
      execute: true,
    })

    expect(task.status).toBe('awaiting_approval')
    expect(task.plan).toHaveLength(2)
    expect(task.plan[0].status).toBe('completed')
    expect(task.plan[1].status).toBe('awaiting_approval')
    expect(task.plan[1].result).toMatchObject({ count: 2 })
    expect(task.approvalIds).toHaveLength(2)

    const approvals = await Approval.find({
      businessId: staff.businessId,
    })

    expect(approvals).toHaveLength(2)
    expect(approvals.every((approval) => approval.status === 'pending')).toBe(
      true
    )

    const adjustments = approvals
      .map(
        (approval) =>
          (approval.payload as Record<string, unknown>).adjustment
      )
      .sort()

    expect(adjustments).toEqual([3, 3])

    for (const approval of approvals) {
      const payload = approval.payload as Record<string, unknown>
      expect(payload.taskId).toBe(String(task._id))
      expect(payload.stepId).toBe('prepare_adjustments')
    }

    const products = await Product.find({ businessId: staff.businessId })
    for (const product of products) {
      if (product.name === 'Low Phone') expect(product.quantity).toBe(2)
      if (product.name === 'Low Cable') expect(product.quantity).toBe(1)
    }

    const executions = await AITaskExecution.find({
      businessId: staff.businessId,
      taskId: task._id,
    }).sort({ createdAt: 1 })

    expect(executions).toHaveLength(3)
    expect(executions.map((execution) => execution.stepId)).toEqual([
      'low_stock',
      'prepare_adjustments',
      'prepare_adjustments',
    ])
    expect(executions[0].status).toBe('success')
    expect(executions[0].durationMs).toBeGreaterThanOrEqual(0)
    expect(executions[1].status).toBe('awaiting_approval')

    const activity = await AIActivity.findOne({
      businessId: staff.businessId,
      taskId: task._id,
      stepId: 'low_stock',
    })

    expect(activity).not.toBeNull()
    expect(activity?.action).toBe('get_low_stock_products')
    expect(activity?.status).toBe('success')
    expect(typeof activity?.durationMs).toBe('number')
  })

  it('stops safely when a required step fails and skips dependents', async () => {
    const owner = await createActor('owner')

    const task = await createSimpleTaskDoc({
      businessId: owner.businessId,
      userId: owner.userId,
      plan: [
        {
          stepId: 'change_order',
          title: 'Change order status',
          toolName: 'request_order_status_change',
          arguments: {
            orderId: oid(),
            targetStatus: 'confirmed',
          },
          dependsOn: [],
          status: 'pending',
        },
        {
          stepId: 'summary',
          title: 'Sales summary',
          toolName: 'get_sales_summary',
          arguments: {},
          dependsOn: ['change_order'],
          status: 'pending',
        },
      ],
    })

    const result = await executeTask(
      String(task._id),
      owner.businessId
    )

    expect(result.status).toBe('failed')
    expect(result.plan[0].status).toBe('failed')
    expect(result.plan[1].status).toBe('skipped')
    expect(result.error).toContain('Order not found')

    const executions = await AITaskExecution.find({
      taskId: task._id,
    })
    expect(executions).toHaveLength(1)
    expect(executions[0].stepId).toBe('change_order')
    expect(executions[0].status).toBe('failed')
  })

  it('enforces tool-call limits during fan-out', async () => {
    const staff = await createActor('inventory_staff')
    await createProduct(staff.businessId, {
      name: 'Low One',
      quantity: 1,
      lowStockThreshold: 5,
    })
    await createProduct(staff.businessId, {
      name: 'Low Two',
      quantity: 1,
      lowStockThreshold: 5,
    })

    const task = await createAgentTask({
      request: 'Prepare replenishment requests for low-stock products.',
      businessId: staff.businessId,
      userId: staff.userId,
      execute: true,
      limits: {
        maxSteps: 10,
        maxToolCalls: 1,
        maxDurationMs: 30000,
        maxRetries: 0,
      },
    })

    expect(task.status).toBe('failed')
    expect(task.error).toContain('maximum of 1 tool calls')
  })

  it('blocks repeated identical tool calls to prevent loops', async () => {
    const owner = await createActor('owner')

    const task = await createSimpleTaskDoc({
      businessId: owner.businessId,
      userId: owner.userId,
      plan: [1, 2, 3, 4].map((index) => ({
        stepId: `sales_${index}`,
        title: `Sales ${index}`,
        toolName: 'get_sales_summary',
        arguments: {},
        dependsOn: index === 1 ? [] : [`sales_${index - 1}`],
        status: 'pending',
      })),
    })

    const result = await executeTask(
      String(task._id),
      owner.businessId
    )

    expect(result.status).toBe('failed')
    expect(result.plan[3].status).toBe('failed')
    expect(result.error).toContain('repeated tool call')
  })

  it('runs independent read-only steps and records results', async () => {
    const owner = await createActor('owner')
    await createOrder(owner.businessId, owner.userId)

    const task = await createSimpleTaskDoc({
      businessId: owner.businessId,
      userId: owner.userId,
      plan: [
        {
          stepId: 'sales',
          title: 'Sales summary',
          toolName: 'get_sales_summary',
          arguments: {},
          dependsOn: [],
          status: 'pending',
        },
        {
          stepId: 'orders',
          title: 'Recent orders',
          toolName: 'get_recent_orders',
          arguments: { limit: 5 },
          dependsOn: [],
          status: 'pending',
        },
      ],
    })

    const result = await executeTask(
      String(task._id),
      owner.businessId
    )

    expect(result.status).toBe('completed')
    expect(result.plan.every((step) => step.status === 'completed')).toBe(
      true
    )
  })

  it('explains unavailable supplier information instead of inventing it', async () => {
    const owner = await createActor('owner')
    await createProduct(owner.businessId, {
      name: 'Low Supplier Item',
      quantity: 1,
      lowStockThreshold: 5,
    })

    const task = await createAgentTask({
      request: 'Find all low-stock products and show me their suppliers.',
      businessId: owner.businessId,
      userId: owner.userId,
      execute: true,
    })

    expect(task.status).toBe('completed')
    expect(task.summary).toContain('supplier information is not stored')
  })

  it('prevents duplicate execution of the same task', async () => {
    const owner = await createActor('owner')
    const task = await createAgentTask({
      request: 'Show the sales summary',
      businessId: owner.businessId,
      userId: owner.userId,
      execute: true,
    })

    expect(task.status).toBe('completed')

    await expect(
      executeTask(String(task._id), owner.businessId)
    ).rejects.toMatchObject({ statusCode: 409 })

    await expect(
      resumeTask(String(task._id), owner.businessId)
    ).rejects.toMatchObject({ statusCode: 409 })
  })

  it('prevents concurrent duplicate execution claims', async () => {
    const owner = await createActor('owner')
    const task = await createAgentTask({
      request: 'Show the sales summary',
      businessId: owner.businessId,
      userId: owner.userId,
      execute: false,
    })

    const results = await Promise.allSettled([
      executeTask(String(task._id), owner.businessId),
      executeTask(String(task._id), owner.businessId),
    ])

    const fulfilled = results.filter(
      (result) => result.status === 'fulfilled'
    )
    const rejected = results.filter(
      (result) => result.status === 'rejected'
    ) as PromiseRejectedResult[]

    expect(fulfilled).toHaveLength(1)
    expect(rejected).toHaveLength(1)
    expect(
      (rejected[0].reason as TaskExecutionError).statusCode
    ).toBe(409)
  })

  it('recovers an interrupted task without re-running completed steps', async () => {
    const owner = await createActor('owner')
    await createProduct(owner.businessId, {
      name: 'Recovery Item',
      quantity: 1,
      lowStockThreshold: 5,
    })

    const task = await createSimpleTaskDoc({
      businessId: owner.businessId,
      userId: owner.userId,
      status: 'executing',
      plan: [
        {
          stepId: 'sales',
          title: 'Sales summary',
          toolName: 'get_sales_summary',
          arguments: {},
          dependsOn: [],
          status: 'completed',
          result: { totalRevenue: 0, currency: 'LKR' },
        },
        {
          stepId: 'low',
          title: 'Low-stock products',
          toolName: 'get_low_stock_products',
          arguments: {},
          dependsOn: ['sales'],
          status: 'running',
          startedAt: new Date(),
        },
      ],
    })

    const result = await resumeTask(String(task._id), owner.businessId)

    expect(result.status).toBe('completed')
    expect(result.plan[1].status).toBe('completed')

    const executions = await AITaskExecution.find({
      taskId: task._id,
    })
    expect(executions).toHaveLength(1)
    expect(executions[0].stepId).toBe('low')
  })

  it('runs concurrent tasks independently', async () => {
    const owner = await createActor('owner')
    await createProduct(owner.businessId, {
      name: 'Concurrent Low',
      quantity: 1,
      lowStockThreshold: 5,
    })

    const [first, second] = await Promise.all([
      createAgentTask({
        request: 'Show the sales summary',
        businessId: owner.businessId,
        userId: owner.userId,
        execute: true,
      }),
      createAgentTask({
        request: 'Show low-stock products',
        businessId: owner.businessId,
        userId: owner.userId,
        execute: true,
      }),
    ])

    expect(first.status).toBe('completed')
    expect(second.status).toBe('completed')
    expect(String(first._id)).not.toBe(String(second._id))
  })

  it('cancels a pending task once and rejects further cancellation', async () => {
    const owner = await createActor('owner')
    const task = await createAgentTask({
      request: 'Show the sales summary',
      businessId: owner.businessId,
      userId: owner.userId,
      execute: false,
    })

    const cancelled = await cancelTask(
      String(task._id),
      owner.businessId
    )

    expect(cancelled.status).toBe('cancelled')
    expect(cancelled.completedAt).not.toBeNull()

    await expect(
      cancelTask(String(task._id), owner.businessId)
    ).rejects.toMatchObject({ statusCode: 409 })
  })
})

describe('7.4 Human approval and autonomous action control', () => {
  it('executes an approved stock adjustment and completes the linked task', async () => {
    const staff = await createActor('inventory_staff')
    const owner = await createActor('owner')

    // Keep both actors in the same business.
    const ownerMember = await Membership.findOne({
      userId: owner.userId,
    })
    await Membership.deleteOne({ _id: ownerMember?._id })
    await Membership.create({
      userId: owner.userId,
      businessId: staff.businessId,
      role: 'owner',
      status: 'active',
    })

    const product = await createProduct(staff.businessId, {
      name: 'Approval Laptop',
      quantity: 2,
      lowStockThreshold: 5,
    })

    const task = await createAgentTask({
      request: 'Prepare replenishment requests for low-stock products.',
      businessId: staff.businessId,
      userId: staff.userId,
      execute: true,
    })

    expect(task.status).toBe('awaiting_approval')
    const approvalId = String(task.approvalIds[0])

    const approval = await approveAndExecuteRequest(
      staff.businessId,
      approvalId,
      owner.userId
    )

    expect(approval.status).toBe('executed')
    expect(String(approval.reviewedBy)).toBe(owner.userId)

    const updatedProduct = await Product.findById(product._id)
    expect(updatedProduct?.quantity).toBe(5)

    const movements = await StockMovement.find({
      businessId: staff.businessId,
      productId: product._id,
      reason: 'approval_stock_adjustment',
    })
    expect(movements).toHaveLength(1)
    expect(movements[0].previousQuantity).toBe(2)
    expect(movements[0].newQuantity).toBe(5)

    const refreshedTask = await AITask.findById(task._id)
    expect(refreshedTask?.status).toBe('completed')
    expect(refreshedTask?.plan[1].status).toBe('completed')
    expect(refreshedTask?.plan[1].result).toMatchObject({
      approvalStatus: 'executed',
    })

    const decisionActivity = await AIActivity.findOne({
      businessId: staff.businessId,
      action: 'approval_approved',
    })
    expect(decisionActivity).not.toBeNull()
  })

  it('marks the task rejected when the reviewer rejects the approval', async () => {
    const staff = await createActor('inventory_staff')
    const owner = await createActor('owner')
    const ownerMember = await Membership.findOne({
      userId: owner.userId,
    })
    await Membership.deleteOne({ _id: ownerMember?._id })
    await Membership.create({
      userId: owner.userId,
      businessId: staff.businessId,
      role: 'owner',
      status: 'active',
    })

    const product = await createProduct(staff.businessId, {
      name: 'Rejected Laptop',
      quantity: 2,
      lowStockThreshold: 5,
    })

    const task = await createAgentTask({
      request: 'Prepare replenishment requests for low-stock products.',
      businessId: staff.businessId,
      userId: staff.userId,
      execute: true,
    })

    const approvalId = String(task.approvalIds[0])
    await rejectApprovalRequest(staff.businessId, approvalId, owner.userId)

    const refreshedTask = await AITask.findById(task._id)
    expect(refreshedTask?.status).toBe('rejected')
    expect(refreshedTask?.plan[1].status).toBe('failed')

    const unchanged = await Product.findById(product._id)
    expect(unchanged?.quantity).toBe(2)
  })

  it('does not execute expired approvals and leaves the task pending approval', async () => {
    const staff = await createActor('inventory_staff')
    const owner = await createActor('owner')
    const ownerMember = await Membership.findOne({
      userId: owner.userId,
    })
    await Membership.deleteOne({ _id: ownerMember?._id })
    await Membership.create({
      userId: owner.userId,
      businessId: staff.businessId,
      role: 'owner',
      status: 'active',
    })

    const product = await createProduct(staff.businessId, {
      name: 'Expired Laptop',
      quantity: 2,
      lowStockThreshold: 5,
    })

    const task = await createAgentTask({
      request: 'Prepare replenishment requests for low-stock products.',
      businessId: staff.businessId,
      userId: staff.userId,
      execute: true,
    })
    const approvalId = String(task.approvalIds[0])

    await Approval.updateOne(
      { _id: approvalId },
      { $set: { expiresAt: new Date(Date.now() - 1000) } }
    )

    await expect(
      approveAndExecuteRequest(staff.businessId, approvalId, owner.userId)
    ).rejects.toThrow('not found, expired, or already reviewed')

    const unchanged = await Product.findById(product._id)
    expect(unchanged?.quantity).toBe(2)

    const refreshedTask = await AITask.findById(task._id)
    expect(refreshedTask?.status).toBe('awaiting_approval')
  })

  it('does not allow the requesting employee to approve their own AI request', async () => {
    const staff = await createActor('inventory_staff')
    const product = await createProduct(staff.businessId, {
      name: 'Self Approve Laptop',
      quantity: 2,
      lowStockThreshold: 5,
    })

    const task = await createAgentTask({
      request: 'Prepare replenishment requests for low-stock products.',
      businessId: staff.businessId,
      userId: staff.userId,
      execute: true,
    })
    const approvalId = String(task.approvalIds[0])

    await expect(
      approveAndExecuteRequest(
        staff.businessId,
        approvalId,
        staff.userId
      )
    ).rejects.toThrow(/owners and admins/i)

    const unchanged = await Product.findById(product._id)
    expect(unchanged?.quantity).toBe(2)
  })
})

describe('7.5 AI task and execution management', () => {
  it('stores task plan, status and history scoped to the business', async () => {
    const owner = await createActor('owner')
    const otherOwner = await createActor('owner')

    const task = await createAgentTask({
      request: 'Show the sales summary',
      businessId: owner.businessId,
      userId: owner.userId,
      execute: false,
    })

    expect(task.status).toBe('pending')
    expect(task.plan).toHaveLength(1)
    expect(task.plan[0].toolName).toBe('get_sales_summary')

    const ownTasks = await listAgentTasks(owner.businessId)
    expect(ownTasks.map((item) => String(item._id))).toContain(
      String(task._id)
    )

    const otherTasks = await listAgentTasks(otherOwner.businessId)
    expect(otherTasks).toHaveLength(0)

    await expect(
      getAgentTask(otherOwner.businessId, String(task._id))
    ).rejects.toMatchObject({ statusCode: 404 })

    const executed = await executeTask(
      String(task._id),
      owner.businessId
    )
    expect(executed.status).toBe('completed')

    const refreshed = await getAgentTask(
      owner.businessId,
      String(task._id)
    )
    expect(refreshed.status).toBe('completed')
    expect(refreshed.completedAt).not.toBeNull()
  })
})

describe('7.6 Proactive business monitoring', () => {
  it('runs rule-based monitoring and avoids duplicate alerts', async () => {
    const owner = await createActor('owner')
    const product = await createProduct(owner.businessId, {
      name: 'Monitor Low Product',
      quantity: 1,
      lowStockThreshold: 5,
    })

    const order = await createOrder(owner.businessId, owner.userId, {
      quantity: 2,
    })
    await ordersService.recordOrderPayment(
      owner.businessId,
      String(order._id),
      owner.userId,
      { amount: 100, method: 'cash', reference: 'monitor-partial' }
    )
    await Order.collection.updateOne(
      { _id: order._id },
      { $set: { createdAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000) } }
    )

    await Approval.create({
      businessId: owner.businessId,
      requestedBy: owner.userId,
      type: 'inventory_stock_adjustment',
      title: 'Monitor approval',
      description: 'Pending approval for monitoring',
      risk: 'low',
      payload: { productId: String(product._id), adjustment: 1 },
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    })

    const firstRun = await runMonitoringForBusiness(owner.businessId)
    expect(firstRun.alertsCreated).toBeGreaterThanOrEqual(4)

    const alerts = await BusinessAlert.find({
      businessId: owner.businessId,
    })
    const types = new Set(alerts.map((alert) => alert.type))

    expect(types.has('low_stock')).toBe(true)
    expect(types.has('pending_orders')).toBe(true)
    expect(types.has('overdue_payments')).toBe(true)
    expect(types.has('pending_approvals')).toBe(true)

    const alertCountBefore = alerts.length
    const secondRun = await runMonitoringForBusiness(owner.businessId)
    expect(secondRun.alertsCreated).toBe(0)
    expect(
      await BusinessAlert.countDocuments({
        businessId: owner.businessId,
      })
    ).toBe(alertCountBefore)

    const events = await AutomationEvent.find({
      businessId: owner.businessId,
    })
    expect(events.length).toBeGreaterThan(0)
  })

  it('detects unusual sales activity against the trailing average', async () => {
    const owner = await createActor('owner')
    const order = await createOrder(owner.businessId, owner.userId, {
      quantity: 2,
    })
    await ordersService.recordOrderPayment(
      owner.businessId,
      String(order._id),
      owner.userId,
      { amount: 300, method: 'cash', reference: 'baseline-sale' }
    )
    await Order.collection.updateOne(
      { _id: order._id },
      { $set: { createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) } }
    )

    await runMonitoringForBusiness(owner.businessId)

    const alert = await BusinessAlert.findOne({
      businessId: owner.businessId,
      type: 'unusual_sales',
    })
    expect(alert).not.toBeNull()
    expect(alert?.metadata).toMatchObject({ direction: 'drop' })
  })

  it('filters alerts by employee permissions and supports acknowledgement', async () => {
    const owner = await createActor('owner')
    const inventoryStaff = await createMember(
      owner.businessId,
      'inventory_staff'
    )
    const cashier = await createMember(owner.businessId, 'cashier')

    await createProduct(owner.businessId, {
      name: 'Permission Low Product',
      quantity: 1,
      lowStockThreshold: 5,
    })
    await createOrder(owner.businessId, owner.userId)

    await runMonitoringForBusiness(owner.businessId)

    const staffAlerts = await getAlertsForActor(
      owner.businessId,
      ROLE_PERMISSIONS.inventory_staff
    )
    expect(staffAlerts.length).toBeGreaterThan(0)
    expect(
      staffAlerts.every((alert) => alert.type === 'low_stock')
    ).toBe(true)

    const cashierAlerts = await getAlertsForActor(
      owner.businessId,
      ROLE_PERMISSIONS.cashier
    )
    expect(
      cashierAlerts.every((alert) => alert.type === 'pending_orders')
    ).toBe(true)

    const ownerAlerts = await getAlertsForActor(
      owner.businessId,
      ROLE_PERMISSIONS.owner
    )
    expect(ownerAlerts.length).toBeGreaterThan(staffAlerts.length)

    const pendingOrderAlert = ownerAlerts.find(
      (alert) => alert.type === 'pending_orders'
    )
    expect(pendingOrderAlert).toBeTruthy()

    const forbiddenAck = await request(app)
      .patch(`/api/v1/ai/alerts/${String(pendingOrderAlert?._id)}/acknowledge`)
      .set(auth(inventoryStaff.token))

    expect(forbiddenAck.status).toBe(403)

    const allowedAck = await request(app)
      .patch(`/api/v1/ai/alerts/${String(pendingOrderAlert?._id)}/acknowledge`)
      .set(auth(cashier.token))

    expect(allowedAck.status).toBe(200)
    expect(allowedAck.body.data.status).toBe('acknowledged')
  })

  it('schedules monitoring only when an interval is configured', () => {
    const previous = process.env.MONITORING_INTERVAL_MINUTES

    try {
      delete process.env.MONITORING_INTERVAL_MINUTES
      expect(getMonitoringIntervalMs()).toBe(0)
      expect(startMonitoringScheduler()).toBeNull()

      process.env.MONITORING_INTERVAL_MINUTES = '5'
      expect(getMonitoringIntervalMs()).toBe(300000)

      const timer = startMonitoringScheduler()
      expect(timer).not.toBeNull()
      stopMonitoringScheduler()

      delete process.env.MONITORING_INTERVAL_MINUTES
      expect(startMonitoringScheduler()).toBeNull()
    } finally {
      stopMonitoringScheduler()

      if (previous === undefined) {
        delete process.env.MONITORING_INTERVAL_MINUTES
      } else {
        process.env.MONITORING_INTERVAL_MINUTES = previous
      }
    }
  })
})

describe('7.7 AI memory and business context', () => {
  it('stores confirmed memory scoped per business with retention', async () => {
    const owner = await createActor('owner')
    const otherOwner = await createActor('owner')

    const memory = await upsertBusinessMemory(
      owner.businessId,
      owner.userId,
      {
        key: 'laptop accessories minimum stock',
        value: 'Our minimum stock threshold for laptop accessories is usually 10 units.',
        category: 'preference',
        retentionDays: 30,
      }
    )

    expect(memory.confirmed).toBe(false)
    expect(memory.expiresAt).toBeInstanceOf(Date)

    expect(
      await getConfirmedMemoryContext(owner.businessId)
    ).toEqual([])

    await confirmBusinessMemory(
      owner.businessId,
      String(memory._id),
      owner.userId
    )

    const context = await getConfirmedMemoryContext(owner.businessId)
    expect(context.some((entry) => entry.includes('laptop accessories'))).toBe(
      true
    )

    await upsertBusinessMemory(
      otherOwner.businessId,
      otherOwner.userId,
      {
        key: 'laptop accessories minimum stock',
        value: 'Other business value',
        confirmed: true,
      }
    )

    const otherContext = await getConfirmedMemoryContext(
      otherOwner.businessId
    )
    expect(
      otherContext.some((entry) => entry.includes('Other business value'))
    ).toBe(true)
    expect(
      otherContext.some((entry) => entry.includes('10 units'))
    ).toBe(false)

    const listed = await listBusinessMemory(owner.businessId, {
      includeUnconfirmed: true,
    })
    expect(listed).toHaveLength(1)

    await deleteBusinessMemory(owner.businessId, String(memory._id))
    expect(await BusinessMemory.countDocuments({ businessId: owner.businessId })).toBe(0)
  })

  it('restricts memory management to appropriate permissions', async () => {
    const owner = await createActor('owner')
    const manager = await createMember(owner.businessId, 'manager')
    const cashier = await createMember(owner.businessId, 'cashier')

    const ownerSave = await request(app)
      .post('/api/v1/ai/memory')
      .set(auth(owner.token))
      .send({
        key: 'preferred supplier',
        value: 'Local distributor',
        category: 'preference',
      })

    expect(ownerSave.status).toBe(200)

    const managerList = await request(app)
      .get('/api/v1/ai/memory')
      .set(auth(manager.token))
    expect(managerList.status).toBe(200)

    const managerSave = await request(app)
      .post('/api/v1/ai/memory')
      .set(auth(manager.token))
      .send({ key: 'manager key', value: 'value' })
    expect(managerSave.status).toBe(403)

    const cashierList = await request(app)
      .get('/api/v1/ai/memory')
      .set(auth(cashier.token))
    expect(cashierList.status).toBe(403)
  })
})

describe('7.8 AI observability, security and testing', () => {
  it('prevents AI from bypassing backend permissions through the task API', async () => {
    const cashier = await createActor('cashier')

    const response = await request(app)
      .post('/api/v1/ai/tasks')
      .set(auth(cashier.token))
      .send({
        request: 'Show me the business sales summary',
        execute: true,
      })

    expect(response.status).toBe(201)
    expect(response.body.data.status).toBe('failed')
    expect(response.body.data.error).toContain(PERMISSIONS.REPORTS_VIEW)
    expect(response.body.data.plan[0].status).toBe('failed')

    expect(await AITaskExecution.countDocuments({})).toBe(0)
    expect(await Approval.countDocuments({})).toBe(0)
  })

  it('scopes task endpoints to the active business', async () => {
    const owner = await createActor('owner')
    const otherOwner = await createActor('owner')

    const task = await createAgentTask({
      request: 'Show the sales summary',
      businessId: owner.businessId,
      userId: owner.userId,
      execute: false,
    })

    const foreign = await request(app)
      .get(`/api/v1/ai/tasks/${String(task._id)}`)
      .set(auth(otherOwner.token))

    expect(foreign.status).toBe(404)

    const own = await request(app)
      .get(`/api/v1/ai/tasks/${String(task._id)}`)
      .set(auth(owner.token))

    expect(own.status).toBe(200)
    expect(own.body.data.taskId).toBe(String(task._id))
  })

  it('executes a task end-to-end through the API and lists executions', async () => {
    const staff = await createActor('inventory_staff')
    await createProduct(staff.businessId, { name: 'API Product' })

    const createResponse = await request(app)
      .post('/api/v1/ai/tasks')
      .set(auth(staff.token))
      .send({
        request: 'List my inventory products',
        execute: true,
      })

    expect(createResponse.status).toBe(201)
    expect(createResponse.body.data.status).toBe('completed')

    const taskId = createResponse.body.data.taskId

    const detail = await request(app)
      .get(`/api/v1/ai/tasks/${taskId}`)
      .set(auth(staff.token))

    expect(detail.status).toBe(200)
    expect(detail.body.data.executions).toHaveLength(1)
    expect(detail.body.data.executions[0]).toMatchObject({
      stepId: 'inventory',
      toolName: 'get_inventory_products',
      status: 'success',
    })
    expect(detail.body.data.executions[0].taskId).toBe(taskId)

    const list = await request(app)
      .get('/api/v1/ai/tasks')
      .set(auth(staff.token))
    expect(list.status).toBe(200)
    expect(list.body.count).toBe(1)

    const capabilities = await request(app)
      .get('/api/v1/ai/capabilities')
      .set(auth(staff.token))
    expect(capabilities.status).toBe(200)
    expect(
      capabilities.body.data.some(
        (entry: { capability: string }) => entry.capability === 'inventory'
      )
    ).toBe(true)
  })

  it('rejects malformed task and memory requests', async () => {
    const owner = await createActor('owner')

    const badTask = await request(app)
      .post('/api/v1/ai/tasks')
      .set(auth(owner.token))
      .send({})

    expect(badTask.status).toBe(400)

    const badMemory = await request(app)
      .post('/api/v1/ai/memory')
      .set(auth(owner.token))
      .send({ key: '', value: '' })

    expect(badMemory.status).toBe(400)
  })

  it('detects repeated tool invocations directly in the execution guard', () => {
    const guard = new ExecutionGuard({
      maxSteps: 10,
      maxToolCalls: 10,
      maxDurationMs: 1000,
      maxRetries: 0,
    })

    guard.recordToolInvocation('get_sales_summary', {})
    guard.recordToolInvocation('get_sales_summary', {})
    guard.recordToolInvocation('get_sales_summary', {})

    expect(() =>
      guard.recordToolInvocation('get_sales_summary', {})
    ).toThrow(ExecutionGuardError)

    guard.countToolCall('get_sales_summary')
    expect(() => guard.assertStepNotExecuted('missing')).not.toThrow()
  })

  it('maps alert types to permissions for access control', () => {
    expect(ALERT_PERMISSIONS.low_stock).toBe(
      PERMISSIONS.INVENTORY_VIEW
    )
    expect(ALERT_PERMISSIONS.unusual_sales).toBe(
      PERMISSIONS.REPORTS_VIEW
    )
    expect(ALERT_PERMISSIONS.overdue_payments).toBe(
      PERMISSIONS.PAYMENTS_VIEW
    )
    expect(ALERT_PERMISSIONS.pending_approvals).toBe(
      PERMISSIONS.APPROVALS_VIEW
    )
  })

  it('exposes agent context type and ensures tasks are business scoped', async () => {
    const owner = await createActor('owner')
    const context: AgentExecutionContext = await buildAgentContext(
      owner.businessId,
      owner.userId
    )
    expect(context.userId).toBe(owner.userId)
    expect(context.membershipId).toBeTruthy()
  })
})
