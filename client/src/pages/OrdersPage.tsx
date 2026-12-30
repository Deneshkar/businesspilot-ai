
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react'
import {
  ShoppingCart,
  Search,
  Clock,
  CheckCircle2,
  Package,
  Eye,
  Filter,
  X,
  Plus,
  RefreshCw,
  CreditCard,
  Wallet,
  History,
} from 'lucide-react'

import {
  getOrders,
  createOrder,
  updateOrderStatus,
  recordOrderPayment,
  type Order,
  type OrderStatus,
  type PaymentMethod,
} from '../services/orderService'

import { getCustomers, type Customer } from '../services/customerService'
import { getProducts, type Product } from '../services/inventoryService'
import { PERMISSIONS } from '../config/permissions'
import { usePermissions } from '../context/PermissionContext'
import PermissionGuard from '../components/PermissionGuard'
import { getApiErrorMessage } from '../services/api'

type OrderFilter = 'all' | OrderStatus

function OrdersPage() {
  const { hasPermission } = usePermissions()
  const [orders, setOrders] = useState<Order[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [products, setProducts] = useState<Product[]>([])

  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<OrderFilter>('all')
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [showForm, setShowForm] = useState(false)
  const [customerId, setCustomerId] = useState('')
  const [productId, setProductId] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [notes, setNotes] = useState('')

  // Payment form state
  const [showPaymentForm, setShowPaymentForm] = useState(false)
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>('cash')
  const [paymentReference, setPaymentReference] = useState('')

  const loadData = useCallback(async () => {
    try {
      setLoading(true)
      setError('')

      const [orderData, customerData, productData] = await Promise.all([
        getOrders(),
        hasPermission(PERMISSIONS.CUSTOMERS_VIEW)
          ? getCustomers()
          : Promise.resolve<Customer[]>([]),
        hasPermission(PERMISSIONS.INVENTORY_VIEW)
          ? getProducts()
          : Promise.resolve<Product[]>([]),
      ])

      setOrders(orderData)
      setCustomers(customerData)
      setProducts(productData)
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(err, 'Unable to load order information.')
      )
    } finally {
      setLoading(false)
    }
  }, [hasPermission])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const filteredOrders = useMemo(() => {
    const query = search.toLowerCase().trim()

    return orders.filter((order) => {
      const customerName =
        typeof order.customerId === 'object'
          ? order.customerId?.name || ''
          : ''

      const matchesSearch =
        order.orderNumber.toLowerCase().includes(query) ||
        customerName.toLowerCase().includes(query) ||
        order.items.some((item) =>
          item.productName.toLowerCase().includes(query)
        )

      return matchesSearch && (filter === 'all' || order.status === filter)
    })
  }, [orders, search, filter])

  const pending = orders.filter((o) => o.status === 'pending').length
  const confirmed = orders.filter((o) => o.status === 'confirmed').length
  const completed = orders.filter((o) => o.status === 'completed').length
  const cancelled = orders.filter((o) => o.status === 'cancelled').length

  const formatPrice = (amount: number) =>
    `LKR ${amount.toLocaleString('en-LK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`

  const formatDate = (date: string) =>
    new Date(date).toLocaleDateString('en-LK', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })

  const formatDateTime = (date: string) =>
    new Date(date).toLocaleString('en-LK', {
      dateStyle: 'medium',
      timeStyle: 'short',
    })

  const statusStyle = (status: OrderStatus) => {
    const styles: Record<OrderStatus, string> = {
      pending: 'bg-amber-500/10 text-amber-400',
      confirmed: 'bg-blue-500/10 text-blue-400',
      completed: 'bg-emerald-500/10 text-emerald-400',
      cancelled: 'bg-red-500/10 text-red-400',
    }

    return styles[status]
  }

  const paymentStyle = (status: string) => {
    const styles: Record<string, string> = {
      unpaid: 'bg-red-500/10 text-red-400',
      partially_paid: 'bg-amber-500/10 text-amber-400',
      paid: 'bg-emerald-500/10 text-emerald-400',
      refunded: 'bg-slate-500/10 text-slate-400',
    }

    return styles[status] || 'bg-slate-800 text-slate-300'
  }

  const showMessage = (message: string) => {
    setSuccess(message)
    setError('')
    window.setTimeout(() => setSuccess(''), 3000)
  }

  const handleCreateOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (!customerId || !productId || quantity < 1) {
      setError('Please select a customer, product and valid quantity.')
      return
    }

    try {
      setSaving(true)
      setError('')

      await createOrder({
        customerId,
        items: [{ productId, quantity }],
        notes: notes.trim() || undefined,
      })

      setShowForm(false)
      setCustomerId('')
      setProductId('')
      setQuantity(1)
      setNotes('')

      showMessage('Order created successfully.')
      await loadData()
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(
          err,
          'Unable to create order. Please check product stock.'
        )
      )
    } finally {
      setSaving(false)
    }
  }

  const handleStatusUpdate = async (status: OrderStatus) => {
    if (!selectedOrder) return

    try {
      setSaving(true)
      setError('')

      await updateOrderStatus(selectedOrder._id, status)

      setSelectedOrder(null)
      showMessage('Order status updated successfully.')
      await loadData()
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(err, 'Unable to update order status.')
      )
    } finally {
      setSaving(false)
    }
  }

  const handleRecordPayment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (!selectedOrder) return

    const amount = Number(paymentAmount)
    const amountPaid = selectedOrder.amountPaid ?? 0
    const remaining = selectedOrder.totalAmount - amountPaid

    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a valid payment amount.')
      return
    }

    if (amount > remaining) {
      setError(
        `Payment cannot exceed the remaining balance of ${formatPrice(remaining)}.`
      )
      return
    }

    try {
      setSaving(true)
      setError('')

      const updatedOrder = await recordOrderPayment(
        selectedOrder._id,
        {
          amount,
          method: paymentMethod,
          reference: paymentReference.trim() || undefined,
        }
      )

      setSelectedOrder(updatedOrder)
      setShowPaymentForm(false)
      setPaymentAmount('')
      setPaymentMethod('cash')
      setPaymentReference('')

      showMessage('Payment recorded successfully.')
      await loadData()
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(err, 'Unable to record payment.')
      )
    } finally {
      setSaving(false)
    }
  }

  const summary = [
    {
      title: 'Total Orders',
      value: orders.length,
      icon: ShoppingCart,
      color: 'text-violet-400',
      bg: 'bg-violet-500/10',
    },
    {
      title: 'Pending',
      value: pending,
      icon: Clock,
      color: 'text-amber-400',
      bg: 'bg-amber-500/10',
    },
    {
      title: 'Confirmed',
      value: confirmed,
      icon: Package,
      color: 'text-blue-400',
      bg: 'bg-blue-500/10',
    },
    {
      title: 'Completed',
      value: completed,
      icon: CheckCircle2,
      color: 'text-emerald-400',
      bg: 'bg-emerald-500/10',
    },
  ]

  const selectedProduct = products.find((p) => p._id === productId)

  const getCustomerName = (order: Order) =>
    typeof order.customerId === 'object'
      ? order.customerId?.name || 'Unknown customer'
      : 'Customer information unavailable'

  const getCustomerEmail = (order: Order) =>
    typeof order.customerId === 'object'
      ? order.customerId?.email || 'No email'
      : 'No email'

  const selectedAmountPaid = selectedOrder?.amountPaid ?? 0
  const selectedRemaining = selectedOrder
    ? Math.max(0, selectedOrder.totalAmount - selectedAmountPaid)
    : 0

  const canViewCustomers = hasPermission(PERMISSIONS.CUSTOMERS_VIEW)
  const canViewProducts = hasPermission(PERMISSIONS.INVENTORY_VIEW)
  const canUpdateStatus = hasPermission(PERMISSIONS.ORDERS_UPDATE_STATUS)
  const canCancelOrder = hasPermission(PERMISSIONS.ORDERS_CANCEL)

  return (
    <div className="space-y-7">
      {/* Header */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            Orders Management
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Track customer orders, payments and fulfilment.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => void loadData()}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2.5 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw size={17} />
            Refresh
          </button>

          <PermissionGuard permission={PERMISSIONS.ORDERS_CREATE}>
            <button
              onClick={() => {
                setError('')
                setShowForm(true)
              }}
              className="flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
            >
              <Plus size={18} />
              Create Order
            </button>
          </PermissionGuard>
        </div>
      </section>

      {/* Notifications */}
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

      {/* Summary */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summary.map((item) => {
          const Icon = item.icon

          return (
            <div
              key={item.title}
              className="rounded-xl border border-slate-800 bg-slate-950 p-5"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-400">{item.title}</p>
                <div className={`rounded-lg p-2 ${item.bg}`}>
                  <Icon size={20} className={item.color} />
                </div>
              </div>
              <h2 className="mt-4 text-3xl font-bold text-white">
                {loading ? '—' : item.value}
              </h2>
            </div>
          )
        })}
      </section>

      {/* Orders Table */}
      <section className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
        <div className="flex flex-col gap-4 border-b border-slate-800 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Customer Orders
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              View orders and manage customer payments.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search orders..."
                className="w-full rounded-lg border border-slate-700 bg-slate-900 py-2.5 pl-10 pr-4 text-sm text-white outline-none placeholder:text-slate-500 focus:border-violet-500 sm:w-64"
              />
            </div>

            <div className="relative">
              <Filter
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <select
                value={filter}
                onChange={(event) =>
                  setFilter(event.target.value as OrderFilter)
                }
                className="w-full appearance-none rounded-lg border border-slate-700 bg-slate-900 py-2.5 pl-9 pr-4 text-sm text-white outline-none focus:border-violet-500 sm:w-40"
              >
                <option value="all">All Orders</option>
                <option value="pending">Pending</option>
                <option value="confirmed">Confirmed</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[950px] text-left">
            <thead className="bg-slate-900/70">
              <tr className="text-xs uppercase tracking-wider text-slate-400">
                <th className="px-5 py-4 font-medium">Order ID</th>
                <th className="px-5 py-4 font-medium">Customer</th>
                <th className="px-5 py-4 font-medium">Products</th>
                <th className="px-5 py-4 font-medium">Total</th>
                <th className="px-5 py-4 font-medium">Date</th>
                <th className="px-5 py-4 font-medium">Payment</th>
                <th className="px-5 py-4 font-medium">Status</th>
                <th className="px-5 py-4 font-medium">Action</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-sm text-slate-400">
                    Loading orders...
                  </td>
                </tr>
              ) : (
                <>
                  {filteredOrders.map((order) => (
                    <tr
                      key={order._id}
                      className="transition hover:bg-slate-900/60"
                    >
                      <td className="px-5 py-4 text-sm font-semibold text-violet-400">
                        {order.orderNumber}
                      </td>

                      <td className="px-5 py-4">
                        <p className="text-sm font-medium text-white">
                          {getCustomerName(order)}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {getCustomerEmail(order)}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        {order.items.map((item, index) => (
                          <p key={`${item.productId}-${index}`} className="text-sm text-white">
                            {item.productName} × {item.quantity}
                          </p>
                        ))}
                      </td>

                      <td className="px-5 py-4 text-sm font-medium text-white">
                        {formatPrice(order.totalAmount)}
                      </td>

                      <td className="px-5 py-4 text-sm text-slate-400">
                        {formatDate(order.createdAt)}
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex flex-col items-start gap-1.5">
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${
                              order.paymentStatus === 'paid'
                                ? 'bg-emerald-500/10 text-emerald-400'
                                : order.paymentStatus === 'partially_paid'
                                  ? 'bg-amber-500/10 text-amber-400'
                                  : 'bg-red-500/10 text-red-400'
                            }`}
                          >
                            {order.paymentStatus === 'partially_paid'
                              ? 'Partially Paid'
                              : order.paymentStatus === 'paid'
                                ? 'Paid'
                                : 'Unpaid'}
                          </span>

                          {order.paymentStatus === 'partially_paid' && (
                            <div className="text-xs">
                              <span className="text-amber-400 font-semibold">
                                LKR {(order.totalAmount - order.amountPaid).toLocaleString(
                                  'en-LK',
                                  { minimumFractionDigits: 2 }
                                )}
                              </span>
                              <p className="text-slate-500">Remaining</p>
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <span className={`rounded-full px-3 py-1 text-xs font-medium ${statusStyle(order.status)}`}>
                          {order.status}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <button
                          onClick={() => {
                            setSelectedOrder(order)
                            setShowPaymentForm(false)
                            setError('')
                          }}
                          className="flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800"
                        >
                          <Eye size={16} />
                          View
                        </button>
                      </td>
                    </tr>
                  ))}

                  {filteredOrders.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-sm text-slate-400">
                        No matching orders found.
                      </td>
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-slate-800 px-5 py-4 text-xs text-slate-500">
          Showing {filteredOrders.length} of {orders.length} orders
          <span className="ml-3">Cancelled: {cancelled}</span>
        </div>
      </section>

      {/* Create Order Modal */}
      {showForm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/70 p-4">
          <form
            onSubmit={handleCreateOrder}
            className="my-auto w-full max-w-lg space-y-5 rounded-2xl border border-slate-700 bg-slate-950 p-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Create New Order</h2>
              <button type="button" onClick={() => setShowForm(false)}>
                <X size={22} className="text-slate-400 hover:text-white" />
              </button>
            </div>

            {(!canViewCustomers || !canViewProducts) && (
              <p className="rounded-lg border border-amber-500/20 bg-amber-500/10 p-3 text-sm text-amber-300">
                You do not have permission to view the{' '}
                {!canViewCustomers && !canViewProducts
                  ? 'customer and product'
                  : !canViewCustomers
                    ? 'customer'
                    : 'product'}{' '}
                lists needed to create an order.
              </p>
            )}

            <label className="block">
              <span className="mb-2 block text-sm text-slate-300">Select Customer</span>
              <select
                required
                disabled={!canViewCustomers}
                value={customerId}
                onChange={(event) => setCustomerId(event.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-3 text-sm text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                <option value="">Choose a customer</option>
                {customers.map((customer) => (
                  <option key={customer._id} value={customer._id}>
                    {customer.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-2 block text-sm text-slate-300">Select Product</span>
              <select
                required
                disabled={!canViewProducts}
                value={productId}
                onChange={(event) => setProductId(event.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-3 text-sm text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                <option value="">Choose a product</option>
                {products.filter((product) => product.isActive).map((product) => (
                  <option key={product._id} value={product._id}>
                    {product.name} — Stock: {product.quantity}
                  </option>
                ))}
              </select>
            </label>

            {selectedProduct && (
              <div className="rounded-lg bg-slate-900 p-4">
                <p className="text-sm text-slate-300">
                  Selling price: {formatPrice(selectedProduct.sellingPrice)}
                </p>
                <p className="mt-1 text-sm text-slate-300">
                  Available stock: {selectedProduct.quantity}
                </p>
                <p className="mt-2 font-semibold text-violet-400">
                  Estimated total: {formatPrice(selectedProduct.sellingPrice * quantity)}
                </p>
              </div>
            )}

            <label className="block">
              <span className="mb-2 block text-sm text-slate-300">Quantity</span>
              <input
                type="number"
                min="1"
                max={selectedProduct?.quantity}
                required
                value={quantity}
                onChange={(event) => setQuantity(Number(event.target.value))}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-3 text-sm text-white"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-sm text-slate-300">Notes (optional)</span>
              <textarea
                rows={3}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-3 text-sm text-white"
              />
            </label>

            {error && (
              <p className="rounded-lg bg-red-500/10 p-3 text-sm text-red-400">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  saving ||
                  !customers.length ||
                  !products.length ||
                  !selectedProduct ||
                  quantity > (selectedProduct?.quantity ?? 0)
                }
                className="rounded-lg bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                {saving ? 'Creating...' : 'Create Order'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Order Details Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/70 p-4">
          <div className="my-auto w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-950 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Order Details</h2>
              <button
                onClick={() => {
                  setSelectedOrder(null)
                  setShowPaymentForm(false)
                  setError('')
                }}
              >
                <X size={22} className="text-slate-400 hover:text-white" />
              </button>
            </div>

            <div className="mt-6 max-h-[75vh] space-y-4 overflow-y-auto pr-1">
              <div>
                <p className="text-xs text-slate-500">Order ID</p>
                <p className="mt-1 font-semibold text-violet-400">
                  {selectedOrder.orderNumber}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">Customer</p>
                <p className="mt-1 text-white">
                  {getCustomerName(selectedOrder)}
                </p>
                <p className="text-xs text-slate-400">
                  {getCustomerEmail(selectedOrder)}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">Products</p>
                {selectedOrder.items.map((item, index) => (
                  <div key={`${item.productId}-${index}`} className="mt-2 text-sm text-white">
                    <p>{item.productName} × {item.quantity}</p>
                    <p className="text-xs text-slate-400">{formatPrice(item.subtotal)}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-lg bg-slate-900 p-4">
                <p className="text-xs text-slate-500">Order Total</p>
                <p className="mt-1 text-xl font-bold text-white">
                  {formatPrice(selectedOrder.totalAmount)}
                </p>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-xs text-slate-500">Amount Paid</p>
                    <p className="mt-1 font-semibold text-emerald-400">
                      {formatPrice(selectedAmountPaid)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Remaining</p>
                    <p className="mt-1 font-semibold text-amber-400">
                      {formatPrice(selectedRemaining)}
                    </p>
                  </div>
                </div>

                <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-700">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{
                      width: `${Math.min(
                        100,
                        selectedOrder.totalAmount > 0
                          ? (selectedAmountPaid / selectedOrder.totalAmount) * 100
                          : 0
                      )}%`,
                    }}
                  />
                </div>
              </div>

              <div>
                <p className="text-xs text-slate-500">Payment Status</p>
                <span className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-medium ${paymentStyle(selectedOrder.paymentStatus)}`}>
                  {selectedOrder.paymentStatus.replace('_', ' ')}
                </span>
              </div>

              {/* Payment History */}
              <PermissionGuard permission={PERMISSIONS.PAYMENTS_VIEW}>
                <div className="border-t border-slate-800 pt-4">
                  <div className="flex items-center gap-2">
                    <History size={17} className="text-violet-400" />
                    <h3 className="text-sm font-semibold text-white">Payment History</h3>
                  </div>

                  {!selectedOrder.payments?.length ? (
                    <p className="mt-3 text-sm text-slate-500">
                      No payments recorded yet.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-3">
                      {selectedOrder.payments.map((payment) => (
                        <div
                          key={payment._id}
                          className="rounded-lg border border-slate-800 bg-slate-900/70 p-3"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="font-semibold text-emerald-400">
                              {formatPrice(payment.amount)}
                            </span>
                            <span className="text-xs capitalize text-slate-400">
                              {payment.method.replace('_', ' ')}
                            </span>
                          </div>
                          <p className="mt-2 text-xs text-slate-500">
                            {formatDateTime(payment.paidAt)}
                          </p>
                          {payment.reference && (
                            <p className="mt-1 text-xs text-slate-400">
                              Reference: {payment.reference}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </PermissionGuard>

              {/* Record Payment */}
              <PermissionGuard permission={PERMISSIONS.PAYMENTS_RECORD}>
                {selectedOrder.paymentStatus !== 'paid' &&
                  selectedOrder.paymentStatus !== 'refunded' &&
                  selectedOrder.status !== 'cancelled' && (
                    <div className="border-t border-slate-800 pt-4">
                    {!showPaymentForm ? (
                      <button
                        onClick={() => {
                          setPaymentAmount(String(selectedRemaining))
                          setShowPaymentForm(true)
                          setError('')
                        }}
                        className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-500"
                      >
                        <CreditCard size={18} />
                        Record Payment
                      </button>
                    ) : (
                      <form onSubmit={handleRecordPayment} className="space-y-4">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-semibold text-white">
                            Record Customer Payment
                          </h3>
                          <button
                            type="button"
                            onClick={() => setShowPaymentForm(false)}
                            className="text-xs text-slate-400 hover:text-white"
                          >
                            Close
                          </button>
                        </div>

                        <div className="rounded-lg bg-slate-900 p-3">
                          <p className="text-xs text-slate-400">Remaining balance</p>
                          <p className="mt-1 text-lg font-bold text-amber-400">
                            {formatPrice(selectedRemaining)}
                          </p>
                        </div>

                        <label className="block">
                          <span className="mb-2 block text-sm text-slate-300">
                            Payment Amount (LKR)
                          </span>
                          <input
                            type="number"
                            min="0.01"
                            max={selectedRemaining}
                            step="0.01"
                            required
                            value={paymentAmount}
                            onChange={(event) => setPaymentAmount(event.target.value)}
                            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-3 text-sm text-white outline-none focus:border-emerald-500"
                          />
                        </label>

                        <label className="block">
                          <span className="mb-2 block text-sm text-slate-300">
                            Payment Method
                          </span>
                          <select
                            value={paymentMethod}
                            onChange={(event) =>
                              setPaymentMethod(event.target.value as PaymentMethod)
                            }
                            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-3 text-sm text-white outline-none focus:border-emerald-500"
                          >
                            <option value="cash">Cash</option>
                            <option value="card">Card</option>
                            <option value="bank_transfer">Bank Transfer</option>
                          </select>
                        </label>

                        <label className="block">
                          <span className="mb-2 block text-sm text-slate-300">
                            Reference Number (optional)
                          </span>
                          <input
                            type="text"
                            maxLength={100}
                            value={paymentReference}
                            onChange={(event) =>
                              setPaymentReference(event.target.value)
                            }
                            placeholder="Transaction or receipt reference"
                            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-3 text-sm text-white outline-none focus:border-emerald-500"
                          />
                        </label>

                        {error && (
                          <p className="rounded-lg bg-red-500/10 p-3 text-sm text-red-400">
                            {error}
                          </p>
                        )}

                        <button
                          type="submit"
                          disabled={saving}
                          className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                        >
                          <Wallet size={17} />
                          {saving ? 'Recording Payment...' : 'Save Payment'}
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </PermissionGuard>

              <div className="border-t border-slate-800 pt-4">
                <p className="text-xs text-slate-500">Current Status</p>
                <span className={`mt-2 inline-block rounded-full px-3 py-1 text-xs ${statusStyle(selectedOrder.status)}`}>
                  {selectedOrder.status}
                </span>
              </div>

              {selectedOrder.notes && (
                <div>
                  <p className="text-xs text-slate-500">Notes</p>
                  <p className="mt-1 text-sm text-slate-300">
                    {selectedOrder.notes}
                  </p>
                </div>
              )}

              {selectedOrder.status !== 'completed' &&
                selectedOrder.status !== 'cancelled' && (
                  canUpdateStatus || canCancelOrder ? (
                    <div className="border-t border-slate-800 pt-4">
                      <p className="mb-3 text-sm font-medium text-white">
                        Update order status
                      </p>

                      <div className="grid grid-cols-2 gap-3">
                        {selectedOrder.status === 'pending' && (
                          <PermissionGuard
                            permission={PERMISSIONS.ORDERS_UPDATE_STATUS}
                          >
                            <button
                              disabled={saving}
                              onClick={() => void handleStatusUpdate('confirmed')}
                              className="rounded-lg bg-blue-600 px-3 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                            >
                              Confirm Order
                            </button>
                          </PermissionGuard>
                        )}

                        {selectedOrder.status === 'confirmed' && (
                          <PermissionGuard
                            permission={PERMISSIONS.ORDERS_UPDATE_STATUS}
                          >
                            <button
                              disabled={saving}
                              onClick={() => void handleStatusUpdate('completed')}
                              className="rounded-lg bg-emerald-600 px-3 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              Complete Order
                            </button>
                          </PermissionGuard>
                        )}

                        <PermissionGuard permission={PERMISSIONS.ORDERS_CANCEL}>
                          <button
                            disabled={saving}
                            onClick={() => void handleStatusUpdate('cancelled')}
                            className="col-span-2 rounded-lg border border-red-500/30 px-3 py-3 text-sm font-semibold text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                          >
                            Cancel Order
                          </button>
                        </PermissionGuard>
                      </div>
                    </div>
                  ) : (
                    <div className="border-t border-slate-800 pt-4">
                      <p className="text-sm text-slate-500">
                        You have view-only access to this order's status.
                      </p>
                    </div>
                  )
                )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default OrdersPage
