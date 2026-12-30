import { beforeAll, afterAll, beforeEach, describe, expect, it } from 'vitest'
import mongoose from 'mongoose'
import { MongoMemoryReplSet } from 'mongodb-memory-server'

import User from '../src/models/User'
import Business from '../src/models/Business'
import Membership from '../src/models/Membership'
import Product from '../src/models/Product'
import Customer from '../src/models/Customer'
import Order from '../src/models/Order'
import StockMovement from '../src/models/StockMovement'
import AutomationEvent from '../src/models/AutomationEvent'

import * as inventoryService from '../src/modules/inventory/inventory.service'
import * as ordersService from '../src/modules/orders/orders.service'
import * as reportsService from '../src/modules/reports/reports.service'
import {
  emitBusinessEvent,
  signWebhookPayload,
  verifyWebhookSignature,
} from '../src/modules/automation/automation.service'

let replSet: MongoMemoryReplSet

interface TestBusiness {
  ownerId: string
  businessId: string
}

const oid = () => new mongoose.Types.ObjectId().toString()

const createBusiness = async (): Promise<TestBusiness> => {
  const owner = await User.create({
    name: 'Test Owner',
    email: `owner-${oid()}@test.com`,
    passwordHash: 'test-password-hash',
  })

  const business = await Business.create({
    name: `Test Business ${oid()}`,
    businessType: 'electronics_retail',
    ownerId: owner._id,
  })

  await Membership.create({
    userId: owner._id,
    businessId: business._id,
    role: 'owner',
    status: 'active',
  })

  return {
    ownerId: owner._id.toString(),
    businessId: business._id.toString(),
  }
}

const createProduct = async (
  businessId: string,
  overrides: Record<string, unknown> = {}
) => {
  return Product.create({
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
}

const createCustomer = async (businessId: string) => {
  return Customer.create({
    businessId,
    name: 'Test Customer',
    email: `customer-${oid()}@test.com`,
    phone: '0771234567',
  })
}

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({
    binary: { version: '6.0.14' },
    replSet: { count: 1 },
  })

  await mongoose.connect(replSet.getUri())
})

beforeEach(async () => {
  await Promise.all([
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

describe('6.1 Inventory reliability', () => {
  it('validates stock quantities and rejects negative values', async () => {
    const { businessId } = await createBusiness()
    const product = await createProduct(businessId)

    await expect(
      inventoryService.updateStock(
        businessId,
        product._id.toString(),
        -1,
        'invalid'
      )
    ).rejects.toThrow('non-negative')

    await expect(
      inventoryService.updateStock(
        businessId,
        product._id.toString(),
        1.5,
        'invalid'
      )
    ).rejects.toThrow('non-negative')
  })

  it('records stock movements for adjustments', async () => {
    const { businessId, ownerId } = await createBusiness()
    const product = await createProduct(businessId, { quantity: 10 })

    const updated = await inventoryService.updateStock(
      businessId,
      product._id.toString(),
      4,
      'stocktake',
      ownerId
    )

    expect(updated?.quantity).toBe(4)

    const movements = await StockMovement.find({
      businessId,
      productId: product._id,
    })

    expect(movements).toHaveLength(1)
    expect(movements[0].type).toBe('adjustment')
    expect(movements[0].quantity).toBe(6)
    expect(movements[0].previousQuantity).toBe(10)
    expect(movements[0].newQuantity).toBe(4)
    expect(movements[0].reason).toBe('stocktake')
  })

  it('prevents lost updates from concurrent stock changes', async () => {
    const { businessId } = await createBusiness()
    const product = await createProduct(businessId, { quantity: 10 })

    const results = await Promise.allSettled([
      inventoryService.updateStock(
        businessId,
        product._id.toString(),
        7,
        'adjust-a'
      ),
      inventoryService.updateStock(
        businessId,
        product._id.toString(),
        3,
        'adjust-b'
      ),
    ])

    const fulfilled = results.filter((r) => r.status === 'fulfilled')
    const rejected = results.filter((r) => r.status === 'rejected')

    // Compare-and-set guarantees at least one update is rejected rather than
    // silently overwriting the other.
    expect(fulfilled.length).toBeGreaterThanOrEqual(1)
    expect(rejected.length).toBeGreaterThanOrEqual(1)

    const finalProduct = await Product.findById(product._id)
    const targetValues = fulfilled.map(
      (r) => (r as PromiseFulfilledResult<typeof product>).value
    )

    expect(
      targetValues.some((doc) => doc.quantity === finalProduct?.quantity)
    ).toBe(true)
  })

  it('audits inventory quantities against stock movements', async () => {
    const { businessId, ownerId } = await createBusiness()

    const product = await inventoryService.createProduct(
      businessId,
      {
        name: 'Audited Product',
        sku: `AUD-${oid()}`,
        category: 'General',
        purchasePrice: 100,
        sellingPrice: 150,
        quantity: 10,
        lowStockThreshold: 2,
      },
      ownerId
    )

    await inventoryService.updateStock(
      businessId,
      product._id.toString(),
      4,
      'stocktake',
      ownerId
    )

    const audit = await inventoryService.auditInventory(businessId)

    expect(audit.checked).toBe(1)
    expect(audit.consistent).toBe(true)
    expect(audit.discrepancies).toHaveLength(0)

    const history = await inventoryService.getStockMovements(
      businessId,
      product._id.toString()
    )
    expect(history).toHaveLength(2)

    // Tamper with quantity directly to ensure the audit detects drift.
    await Product.updateOne(
      { _id: product._id },
      { $set: { quantity: 99 } }
    )

    const inconsistent = await inventoryService.auditInventory(
      businessId
    )
    expect(inconsistent.consistent).toBe(false)
    expect(inconsistent.discrepancies).toHaveLength(1)
    expect(inconsistent.discrepancies[0].recordedQuantity).toBe(99)
    expect(inconsistent.discrepancies[0].expectedQuantity).toBe(4)
  })

  it('emits a low-stock alert when quantity reaches the threshold', async () => {
    const { businessId } = await createBusiness()
    const product = await createProduct(businessId, {
      quantity: 10,
      lowStockThreshold: 5,
    })

    await inventoryService.updateStock(
      businessId,
      product._id.toString(),
      3,
      'sale'
    )

    const events = await AutomationEvent.find({
      businessId,
      type: 'low_stock_alert',
    })

    expect(events).toHaveLength(1)
    expect(events[0].payload.quantity).toBe(3)
  })
})

describe('6.2 Order reliability', () => {
  it('aggregates duplicate products in an order and deducts combined stock', async () => {
    const { businessId, ownerId } = await createBusiness()
    const product = await createProduct(businessId, { quantity: 10 })
    const customer = await createCustomer(businessId)

    const order = (await ordersService.createOrder(
      businessId,
      {
        customerId: customer._id.toString(),
        items: [
          { productId: product._id.toString(), quantity: 2 },
          { productId: product._id.toString(), quantity: 3 },
        ],
      },
      ownerId
    )) as unknown as {
      items: Array<{ quantity: number; subtotal: number }>
      totalAmount: number
    }

    expect(order.items).toHaveLength(1)
    expect(order.items[0].quantity).toBe(5)
    expect(order.totalAmount).toBe(750)

    const updated = await Product.findById(product._id)
    expect(updated?.quantity).toBe(5)

    const movements = await StockMovement.find({
      businessId,
      productId: product._id,
      reason: 'order_creation',
    })
    expect(movements).toHaveLength(1)
    expect(movements[0].quantity).toBe(5)
  })

  it('rejects an order whose aggregated quantity exceeds stock', async () => {
    const { businessId } = await createBusiness()
    const product = await createProduct(businessId, { quantity: 4 })
    const customer = await createCustomer(businessId)

    await expect(
      ordersService.createOrder(businessId, {
        customerId: customer._id.toString(),
        items: [
          { productId: product._id.toString(), quantity: 2 },
          { productId: product._id.toString(), quantity: 3 },
        ],
      })
    ).rejects.toThrow('insufficient stock')

    const unchanged = await Product.findById(product._id)
    expect(unchanged?.quantity).toBe(4)
    expect(await Order.countDocuments({ businessId })).toBe(0)
  })

  it('generates unique order numbers under concurrent creation', async () => {
    const { businessId } = await createBusiness()
    const product = await createProduct(businessId, { quantity: 10 })
    const customer = await createCustomer(businessId)

    const results = await Promise.all([
      ordersService.createOrder(businessId, {
        customerId: customer._id.toString(),
        items: [{ productId: product._id.toString(), quantity: 1 }],
      }),
      ordersService.createOrder(businessId, {
        customerId: customer._id.toString(),
        items: [{ productId: product._id.toString(), quantity: 1 }],
      }),
    ])

    const numbers = results.map(
      (order) => (order as unknown as { orderNumber: string }).orderNumber
    )

    expect(new Set(numbers).size).toBe(2)
    expect(await Order.countDocuments({ businessId })).toBe(2)
  })

  it('enforces valid order status transitions', async () => {
    const { businessId } = await createBusiness()
    const product = await createProduct(businessId, { quantity: 10 })
    const customer = await createCustomer(businessId)

    const order = (await ordersService.createOrder(businessId, {
      customerId: customer._id.toString(),
      items: [{ productId: product._id.toString(), quantity: 1 }],
    })) as unknown as { _id: mongoose.Types.ObjectId }

    // pending -> completed is invalid
    await expect(
      ordersService.updateOrderStatus(
        businessId,
        order._id.toString(),
        'completed'
      )
    ).rejects.toThrow('Invalid order status transition')

    // pending -> confirmed is valid
    const confirmed = await ordersService.updateOrderStatus(
      businessId,
      order._id.toString(),
      'confirmed'
    )
    expect((confirmed as { status: string }).status).toBe('confirmed')

    // confirmed -> completed is valid
    const completed = await ordersService.updateOrderStatus(
      businessId,
      order._id.toString(),
      'completed'
    )
    expect((completed as { status: string }).status).toBe('completed')

    // completed -> cancelled is invalid
    await expect(
      ordersService.updateOrderStatus(
        businessId,
        order._id.toString(),
        'cancelled'
      )
    ).rejects.toThrow('Invalid order status transition')
  })

  it('records order status history with the responsible employee', async () => {
    const { businessId, ownerId } = await createBusiness()
    const product = await createProduct(businessId, { quantity: 10 })
    const customer = await createCustomer(businessId)

    const order = (await ordersService.createOrder(businessId, {
      customerId: customer._id.toString(),
      items: [{ productId: product._id.toString(), quantity: 1 }],
    }, ownerId)) as unknown as { _id: mongoose.Types.ObjectId }

    await ordersService.updateOrderStatus(
      businessId,
      order._id.toString(),
      'confirmed',
      ownerId
    )

    const stored = await Order.findById(order._id)
    expect(stored?.statusHistory.map((entry) => entry.status)).toEqual([
      'pending',
      'confirmed',
    ])
    expect(stored?.statusHistory[1].changedBy?.toString()).toBe(ownerId)
  })

  it('restores stock once and blocks repeated cancellation', async () => {
    const { businessId } = await createBusiness()
    const product = await createProduct(businessId, { quantity: 10 })
    const customer = await createCustomer(businessId)

    const order = (await ordersService.createOrder(businessId, {
      customerId: customer._id.toString(),
      items: [{ productId: product._id.toString(), quantity: 4 }],
    })) as unknown as { _id: mongoose.Types.ObjectId }

    await ordersService.updateOrderStatus(
      businessId,
      order._id.toString(),
      'cancelled'
    )

    let afterFirstCancel = await Product.findById(product._id)
    expect(afterFirstCancel?.quantity).toBe(10)

    await expect(
      ordersService.updateOrderStatus(
        businessId,
        order._id.toString(),
        'cancelled'
      )
    ).rejects.toThrow('Invalid order status transition')

    afterFirstCancel = await Product.findById(product._id)
    expect(afterFirstCancel?.quantity).toBe(10)
  })

  it('keeps concurrent orders from overselling stock', async () => {
    const { businessId } = await createBusiness()
    const product = await createProduct(businessId, { quantity: 10 })
    const customer = await createCustomer(businessId)

    const results = await Promise.allSettled([
      ordersService.createOrder(businessId, {
        customerId: customer._id.toString(),
        items: [{ productId: product._id.toString(), quantity: 6 }],
      }),
      ordersService.createOrder(businessId, {
        customerId: customer._id.toString(),
        items: [{ productId: product._id.toString(), quantity: 6 }],
      }),
    ])

    const fulfilled = results.filter((r) => r.status === 'fulfilled')
    const rejected = results.filter((r) => r.status === 'rejected')

    expect(fulfilled).toHaveLength(1)
    expect(rejected).toHaveLength(1)

    const finalProduct = await Product.findById(product._id)
    expect(finalProduct?.quantity).toBe(4)
    expect(await Order.countDocuments({ businessId })).toBe(1)
  })
})

describe('6.3 Payment accuracy', () => {
  const createOrderFor = async (businessId: string) => {
    const product = await createProduct(businessId, { quantity: 10 })
    const customer = await createCustomer(businessId)
    const order = (await ordersService.createOrder(businessId, {
      customerId: customer._id.toString(),
      items: [{ productId: product._id.toString(), quantity: 2 }],
    })) as unknown as {
      _id: mongoose.Types.ObjectId
      totalAmount: number
    }
    return order
  }

  it('handles partial payments and derives payment status', async () => {
    const { businessId, ownerId } = await createBusiness()
    const order = await createOrderFor(businessId)

    const partial = (await ordersService.recordOrderPayment(
      businessId,
      order._id.toString(),
      ownerId,
      { amount: 150, method: 'cash', reference: 'r-1' }
    )) as unknown as {
      amountPaid: number
      paymentStatus: string
    }

    expect(partial.amountPaid).toBe(150)
    expect(partial.paymentStatus).toBe('partially_paid')

    const paid = (await ordersService.recordOrderPayment(
      businessId,
      order._id.toString(),
      ownerId,
      { amount: 150, method: 'cash', reference: 'r-2' }
    )) as unknown as {
      amountPaid: number
      paymentStatus: string
    }

    expect(paid.amountPaid).toBe(300)
    expect(paid.paymentStatus).toBe('paid')

    const stored = await Order.findById(order._id)
    expect(stored?.payments).toHaveLength(2)
  })

  it('rejects payments exceeding the outstanding balance', async () => {
    const { businessId, ownerId } = await createBusiness()
    const order = await createOrderFor(businessId)

    await expect(
      ordersService.recordOrderPayment(
        businessId,
        order._id.toString(),
        ownerId,
        { amount: 301, method: 'cash' }
      )
    ).rejects.toThrow('Payment exceeds')

    const stored = await Order.findById(order._id)
    expect(stored?.amountPaid).toBe(0)
    expect(stored?.payments).toHaveLength(0)
  })

  it('prevents duplicate payments with the same details', async () => {
    const { businessId, ownerId } = await createBusiness()
    const order = await createOrderFor(businessId)

    await ordersService.recordOrderPayment(
      businessId,
      order._id.toString(),
      ownerId,
      { amount: 100, method: 'cash', reference: 'dup-ref' }
    )

    await expect(
      ordersService.recordOrderPayment(
        businessId,
        order._id.toString(),
        ownerId,
        { amount: 100, method: 'cash', reference: 'dup-ref' }
      )
    ).rejects.toThrow('Duplicate payment')
  })

  it('rejects payments on cancelled orders', async () => {
    const { businessId, ownerId } = await createBusiness()
    const order = await createOrderFor(businessId)

    await ordersService.updateOrderStatus(
      businessId,
      order._id.toString(),
      'cancelled'
    )

    await expect(
      ordersService.recordOrderPayment(
        businessId,
        order._id.toString(),
        ownerId,
        { amount: 100, method: 'cash' }
      )
    ).rejects.toThrow('not eligible for payment')
  })

  it('blocks cancelling orders with recorded payments and keeps the ledger', async () => {
    const { businessId, ownerId } = await createBusiness()
    const order = await createOrderFor(businessId)

    await ordersService.recordOrderPayment(
      businessId,
      order._id.toString(),
      ownerId,
      { amount: 100, method: 'cash', reference: 'partial-1' }
    )

    await expect(
      ordersService.updateOrderStatus(
        businessId,
        order._id.toString(),
        'cancelled',
        ownerId
      )
    ).rejects.toThrow('recorded payments')

    const stored = await Order.findById(order._id)
    expect(stored?.status).toBe('pending')
    expect(stored?.amountPaid).toBe(100)
    expect(stored?.payments).toHaveLength(1)
  })
})

describe('6.4 Financial reports', () => {
  it('reconciles order totals, payments and outstanding balances', async () => {
    const { businessId, ownerId } = await createBusiness()
    const product = await createProduct(businessId, { quantity: 10 })
    const customer = await createCustomer(businessId)

    const order = (await ordersService.createOrder(businessId, {
      customerId: customer._id.toString(),
      items: [{ productId: product._id.toString(), quantity: 2 }],
    })) as unknown as { _id: mongoose.Types.ObjectId }

    await ordersService.recordOrderPayment(
      businessId,
      order._id.toString(),
      ownerId,
      { amount: 100, method: 'cash' }
    )

    const report = await reportsService.getFinancialReconciliation(
      businessId
    )

    expect(report.summary.totalOrders).toBe(1)
    expect(report.summary.totalRevenue).toBe(100)
    expect(report.summary.totalOutstanding).toBe(200)

    expect(report.reconciliation.totalOrders).toBe(1)
    expect(report.reconciliation.totalRevenue).toBe(100)
    expect(report.reconciliation.recordedPaymentsTotal).toBe(100)
    expect(report.reconciliation.totalPaidOrders).toBe(1)
    expect(report.reconciliation.totalUnpaidOrders).toBe(0)

    expect(report.reconciliation.unpaidAndPartiallyPaid).toHaveLength(1)
    expect(
      report.reconciliation.unpaidAndPartiallyPaid[0].outstandingBalance
    ).toBe(200)
  })

  it('supports date range filtering on financial reports', async () => {
    const { businessId } = await createBusiness()
    const product = await createProduct(businessId, { quantity: 10 })
    const customer = await createCustomer(businessId)

    await ordersService.createOrder(businessId, {
      customerId: customer._id.toString(),
      items: [{ productId: product._id.toString(), quantity: 1 }],
    })

    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000)
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)

    const included = await reportsService.getFinancialReconciliation(
      businessId,
      { from: yesterday, to: tomorrow }
    )
    expect(included.summary.totalOrders).toBe(1)

    const future = new Date(Date.now() + 48 * 60 * 60 * 1000)
    const excluded = await reportsService.getFinancialReconciliation(
      businessId,
      { from: future }
    )
    expect(excluded.summary.totalOrders).toBe(0)
  })

  it('values inventory using purchase price', async () => {
    const { businessId } = await createBusiness()

    await createProduct(businessId, {
      quantity: 3,
      purchasePrice: 100,
    })
    await createProduct(businessId, {
      quantity: 2,
      purchasePrice: 50,
    })

    const valuation = await reportsService.getInventoryValuation(
      businessId
    )

    expect(valuation.inventoryValuation.totalProducts).toBe(2)
    expect(valuation.inventoryValuation.totalUnitsInStock).toBe(5)
    expect(valuation.inventoryValuation.totalValue).toBe(400)
    expect(valuation.inventoryValuation.valueBasedOn).toBe('purchasePrice')
  })
})

describe('6.5 Workflow automation', () => {
  it('verifies webhook signatures securely', () => {
    const payload = JSON.stringify({ type: 'new_order' })
    const secret = 'test-webhook-secret'
    const signature = signWebhookPayload(payload, secret)

    expect(verifyWebhookSignature(payload, signature, secret)).toBe(true)
    expect(verifyWebhookSignature(payload, 'wrong', secret)).toBe(false)
    expect(verifyWebhookSignature(payload, undefined, secret)).toBe(false)
    expect(verifyWebhookSignature(payload, signature, undefined)).toBe(false)
  })

  it('emits business events and deduplicates them', async () => {
    const { businessId } = await createBusiness()

    const first = await emitBusinessEvent(
      businessId,
      'new_order',
      { orderNumber: 'ORD-1' },
      'dedupe-key-1'
    )
    const second = await emitBusinessEvent(
      businessId,
      'new_order',
      { orderNumber: 'ORD-1' },
      'dedupe-key-1'
    )

    expect(first?._id.toString()).toBe(second?._id.toString())
    expect(
      await AutomationEvent.countDocuments({ businessId })
    ).toBe(1)
  })

  it('builds daily sales summary and pending payment list', async () => {
    const { businessId } = await createBusiness()
    const product = await createProduct(businessId, { quantity: 10 })
    const customer = await createCustomer(businessId)

    const order = (await ordersService.createOrder(businessId, {
      customerId: customer._id.toString(),
      items: [{ productId: product._id.toString(), quantity: 2 }],
    })) as unknown as {
      _id: mongoose.Types.ObjectId
      totalAmount: number
    }

    const summary = await reportsService.getDashboardSummary(businessId)
    expect(summary.summary.totalOrders).toBe(1)

    const pending = await (
      await import('../src/modules/automation/automation.service')
    ).findPendingPayments(businessId)

    expect(pending).toHaveLength(1)
    expect(pending[0].outstandingBalance).toBe(order.totalAmount)
  })
})

describe('6.6 Business isolation', () => {
  it('scopes orders and payments to their business', async () => {
    const businessA = await createBusiness()
    const businessB = await createBusiness()

    const product = await createProduct(businessA.businessId)
    const customer = await createCustomer(businessA.businessId)

    const order = (await ordersService.createOrder(
      businessA.businessId,
      {
        customerId: customer._id.toString(),
        items: [{ productId: product._id.toString(), quantity: 1 }],
      }
    )) as unknown as { _id: mongoose.Types.ObjectId }

    // Business B must not see or modify Business A's order.
    const foreignOrders = await ordersService.getOrders(
      businessB.businessId
    )
    expect(foreignOrders).toHaveLength(0)

    await expect(
      ordersService.recordOrderPayment(
        businessB.businessId,
        order._id.toString(),
        businessB.ownerId,
        { amount: 100, method: 'cash' }
      )
    ).rejects.toThrow('not eligible for payment')

    await expect(
      ordersService.updateOrderStatus(
        businessB.businessId,
        order._id.toString(),
        'confirmed'
      )
    ).rejects.toThrow('Order not found')

    const untouched = await Order.findById(order._id)
    expect(untouched?.status).toBe('pending')
    expect(untouched?.amountPaid).toBe(0)
  })
})