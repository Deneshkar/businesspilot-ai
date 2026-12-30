import mongoose from 'mongoose'

import Order from '../../models/Order'
import Product from '../../models/Product'
import Customer from '../../models/Customer'

export const getDashboardSummary = async (businessId: string) => {
  const [
    totalProducts,
    totalCustomers,
    totalOrders,
    salesResult,
    lowStockProducts,
    recentOrders,
  ] = await Promise.all([
    Product.countDocuments({
      businessId,
      isActive: true,
    }),

    Customer.countDocuments({
      businessId,
      isActive: true,
    }),

    Order.countDocuments({
      businessId,
    }),

    Order.aggregate([
      {
        $match: {
          businessId: new mongoose.Types.ObjectId(businessId),
          status: { $ne: 'cancelled' },
          amountPaid: { $gt: 0 },
        },
      },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: '$amountPaid' },
        },
      },
    ]),

    Product.find({
      businessId,
      isActive: true,
      $expr: {
        $lte: ['$quantity', '$lowStockThreshold'],
      },
    }).select('name sku quantity lowStockThreshold category'),

    Order.find({ businessId })
      .populate('customerId', 'name')
      .sort({ createdAt: -1 })
      .limit(5),
  ])

  return {
    summary: {
      totalProducts,
      totalCustomers,
      totalOrders,
      totalRevenue: salesResult[0]?.totalRevenue || 0,
      lowStockCount: lowStockProducts.length,
    },
    lowStockProducts,
    recentOrders,
  }
}

// ANALYTICS REPORT

export const getAnalyticsReport = async (
  businessId: string,
  period: '6-months' | '12-months'
) => {
  const months = period === '12-months' ? 12 : 6

  const now = new Date()

  const startDate = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth() - months + 1,
      1
    )
  )

  const businessObjectId = new mongoose.Types.ObjectId(businessId)

  const [
    monthlyRevenue,
    orderDistribution,
    paidOrderStats,
    productsSoldResult,
    inventoryStats,
  ] = await Promise.all([

    // Monthly revenue from paid, non-cancelled orders
    Order.aggregate([
      {
        $match: {
          businessId: businessObjectId,
          status: { $ne: 'cancelled' },
          amountPaid: { $gt: 0 },
          createdAt: { $gte: startDate, $lte: now },
        },
      },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' },
          },
          revenue: { $sum: '$amountPaid' },
        },
      },
    ]),

    // Distribution of all orders by status
    Order.aggregate([
      {
        $match: {
          businessId: businessObjectId,
        },
      },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
        },
      },
    ]),

    // Paid order count and revenue
    Order.aggregate([
      {
        $match: {
          businessId: businessObjectId,
          status: { $ne: 'cancelled' },
          amountPaid: { $gt: 0 },
        },
      },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: '$amountPaid' },
          paidOrderCount: { $sum: 1 },
        },
      },
    ]),

    // Product quantities from paid, non-cancelled orders
    Order.aggregate([
      {
        $match: {
          businessId: businessObjectId,
          paymentStatus: 'paid',
          status: { $ne: 'cancelled' },
        },
      },
      {
        $unwind: '$items',
      },
      {
        $group: {
          _id: null,
          productsSold: { $sum: '$items.quantity' },
        },
      },
    ]),

    // Current inventory statistics
    Product.aggregate([
      {
        $match: {
          businessId: businessObjectId,
          isActive: true,
        },
      },
      {
        $group: {
          _id: null,
          totalProducts: { $sum: 1 },
          totalUnitsInStock: { $sum: '$quantity' },
          lowStockCount: {
            $sum: {
              $cond: [
                { $lte: ['$quantity', '$lowStockThreshold'] },
                1,
                0,
              ],
            },
          },
          outOfStockCount: {
            $sum: {
              $cond: [
                { $eq: ['$quantity', 0] },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),
  ])

  // Fill months without sales with zero
  const revenueByMonth = Array.from(
    { length: months },
    (_, index) => {
      const date = new Date(
        Date.UTC(
          startDate.getUTCFullYear(),
          startDate.getUTCMonth() + index,
          1
        )
      )

      const year = date.getUTCFullYear()
      const month = date.getUTCMonth() + 1

      const matchingRecord = monthlyRevenue.find(
        (record) =>
          record._id.year === year &&
          record._id.month === month
      )

      return {
        month: date.toLocaleString('en-US', {
          month: 'short',
          timeZone: 'UTC',
        }),
        revenue: matchingRecord?.revenue ?? 0,
      }
    }
  )

  // Order status distribution
  const statuses = [
    'pending',
    'confirmed',
    'completed',
    'cancelled',
  ] as const

  const distribution = statuses.map((status) => {
    const record = orderDistribution.find(
      (item) => item._id === status
    )

    return {
      name: status.charAt(0).toUpperCase() + status.slice(1),
      value: record?.count ?? 0,
    }
  })

  // Default values
  const paidStats = paidOrderStats[0] ?? {
    totalRevenue: 0,
    paidOrderCount: 0,
  }

  const inventory = inventoryStats[0] ?? {
    totalProducts: 0,
    totalUnitsInStock: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
  }

  const productsSold =
    productsSoldResult[0]?.productsSold ?? 0

  return {
    period,

    summary: {
      totalRevenue: paidStats.totalRevenue,

      totalOrders: await Order.countDocuments({
        businessId: businessObjectId,
      }),

      averageOrderValue:
        paidStats.paidOrderCount > 0
          ? paidStats.totalRevenue / paidStats.paidOrderCount
          : 0,

      paidOrderCount: paidStats.paidOrderCount,
      productsSold,
    },

    monthlyRevenue: revenueByMonth,

    orderDistribution: distribution,

    inventory: {
      totalProducts: inventory.totalProducts,
      totalUnitsInStock: inventory.totalUnitsInStock,
      lowStockCount: inventory.lowStockCount,
      outOfStockCount: inventory.outOfStockCount,
    },
  }
}

// FINANCIAL RECONCILIATION

export interface DateRangeFilter {
  from?: Date
  to?: Date
}

export const getFinancialReconciliation = async (
  businessId: string,
  range?: DateRangeFilter
) => {
  const businessObjectId = new mongoose.Types.ObjectId(businessId)

  const createdAtFilter: Record<string, Date> = {}
  if (range?.from) createdAtFilter.$gte = range.from
  if (range?.to) createdAtFilter.$lte = range.to

  const hasDateFilter = Object.keys(createdAtFilter).length > 0

  const scopeFilter: Record<string, unknown> = {
    businessId: businessObjectId,
    ...(hasDateFilter ? { createdAt: createdAtFilter } : {}),
  }

  const [
    allOrders,
    paidOrders,
    unpaidOrders,
    paymentSummary,
  ] = await Promise.all([

    // All orders with details
    Order.find(scopeFilter)
      .populate('customerId', 'name')
      .populate('items.productId', 'name sellingPrice')
      .sort({ createdAt: -1 }),

    // Paid orders
    Order.find({
      ...scopeFilter,
      status: { $ne: 'cancelled' },
      amountPaid: { $gt: 0 },
    }),

    // Unpaid orders (no payments)
    Order.find({
      ...scopeFilter,
      status: { $ne: 'cancelled' },
      amountPaid: 0,
    }),

    // Payment summary
    Order.aggregate([
      {
        $match: {
          ...scopeFilter,
          status: { $ne: 'cancelled' },
        },
      },
      {
        $group: {
          _id: null,
          totalOrders: { $sum: 1 },
          totalRevenue: { $sum: '$amountPaid' },
          recordedPaymentsTotal: {
            $sum: { $sum: '$payments.amount' },
          },
          totalPaidOrders: {
            $sum: { $cond: [{ $gt: ['$amountPaid', 0] }, 1, 0] },
          },
          totalUnpaidOrders: {
            $sum: { $cond: [{ $eq: ['$amountPaid', 0] }, 1, 0] },
          },
        },
      },
    ]),
  ])

  // Calculate outstanding balances
  const outstandingBalances = allOrders.map((order) => ({
    orderNumber: order.orderNumber,
    totalAmount: order.totalAmount,
    amountPaid: order.amountPaid,
    outstandingBalance: order.totalAmount - order.amountPaid,
    status: order.status,
    customer: (order.customerId as unknown as { name?: string })?.name,
  }))

  // Calculate unpaid and partially paid balances
  const unpaidAndPartiallyPaid = allOrders
    .filter(
      (order) =>
        order.status !== 'cancelled' &&
        (order.paymentStatus === 'unpaid' ||
          order.paymentStatus === 'partially_paid')
    )
    .map((order) => ({
      orderNumber: order.orderNumber,
      totalAmount: order.totalAmount,
      amountPaid: order.amountPaid,
      outstandingBalance: order.totalAmount - order.amountPaid,
      paymentStatus: order.paymentStatus,
      customer: (order.customerId as unknown as { name?: string })?.name,
    }))

  return {
    reconciliation: {
      totalOrders: paymentSummary[0]?.totalOrders || 0,
      totalRevenue: paymentSummary[0]?.totalRevenue || 0,
      recordedPaymentsTotal: paymentSummary[0]?.recordedPaymentsTotal || 0,
      totalPaidOrders: paymentSummary[0]?.totalPaidOrders || 0,
      totalUnpaidOrders: paymentSummary[0]?.totalUnpaidOrders || 0,
      outstandingBalances,
      unpaidAndPartiallyPaid,
    },
    summary: {
      totalOrders: allOrders.length,
      totalRevenue: paidOrders.reduce(
        (sum, order) => sum + order.amountPaid,
        0
      ),
      totalOutstanding:
        allOrders.reduce(
          (sum, order) => sum + order.totalAmount - order.amountPaid,
          0
        ),
    },
  }
}

// INVENTORY VALUATION

export const getInventoryValuation = async (businessId: string) => {
  const businessObjectId = new mongoose.Types.ObjectId(businessId)

  const products = await Product.find({
    businessId: businessObjectId,
    isActive: true,
  }).select('name sku quantity purchasePrice sellingPrice lowStockThreshold')

  const totalValue = products.reduce(
    (sum, product) => sum + product.quantity * product.purchasePrice,
    0
  )

  const lowStockItems = products.filter(
    (product) => product.quantity <= product.lowStockThreshold
  )

  return {
    inventoryValuation: {
      totalProducts: products.length,
      totalUnitsInStock: products.reduce(
        (sum, product) => sum + product.quantity,
        0
      ),
      totalValue: totalValue,
      valueBasedOn: 'purchasePrice',
      lowStockItems: lowStockItems.map((product) => ({
        name: product.name,
        sku: product.sku,
        quantity: product.quantity,
        lowStockThreshold: product.lowStockThreshold,
        currentValue: product.quantity * product.purchasePrice,
      })),
    },
  }
}