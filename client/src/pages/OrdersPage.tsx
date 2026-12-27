
import { useMemo, useState } from 'react'
import {
  ShoppingCart,
  Search,
  Clock,
  CheckCircle2,
  XCircle,
  Package,
  Eye,
  Filter,
  X,
} from 'lucide-react'

type OrderStatus = 'Pending' | 'Confirmed' | 'Completed' | 'Cancelled'

type Order = {
  id: string
  customer: string
  email: string
  product: string
  quantity: number
  total: number
  date: string
  status: OrderStatus
}

const initialOrders: Order[] = [
  {
    id: 'ORD-1001',
    customer: 'Kasun Perera',
    email: 'kasun@example.com',
    product: 'Samsung Galaxy A55',
    quantity: 2,
    total: 250000,
    date: '2026-12-20',
    status: 'Pending',
  },
  {
    id: 'ORD-1002',
    customer: 'Nimal Fernando',
    email: 'nimal@example.com',
    product: 'Apple iPhone 15',
    quantity: 1,
    total: 245000,
    date: '2026-12-21',
    status: 'Confirmed',
  },
  {
    id: 'ORD-1003',
    customer: 'Amali Silva',
    email: 'amali@example.com',
    product: 'HP Pavilion Laptop',
    quantity: 1,
    total: 285000,
    date: '2026-12-22',
    status: 'Completed',
  },
  {
    id: 'ORD-1004',
    customer: 'Ravindu Jayasuriya',
    email: 'ravindu@example.com',
    product: 'Logitech Wireless Mouse',
    quantity: 3,
    total: 13500,
    date: '2026-12-23',
    status: 'Cancelled',
  },
  {
    id: 'ORD-1005',
    customer: 'Tharushi Perera',
    email: 'tharushi@example.com',
    product: 'Kingston 256GB SSD',
    quantity: 2,
    total: 37000,
    date: '2026-12-24',
    status: 'Pending',
  },
]

type OrderFilter = 'All' | OrderStatus

function OrdersPage() {
  const [orders, setOrders] = useState(initialOrders)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<OrderFilter>('All')
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const matchesSearch =
        order.id.toLowerCase().includes(search.toLowerCase()) ||
        order.customer.toLowerCase().includes(search.toLowerCase()) ||
        order.product.toLowerCase().includes(search.toLowerCase())

      const matchesFilter =
        filter === 'All' || order.status === filter

      return matchesSearch && matchesFilter
    })
  }, [orders, search, filter])

  const pending = orders.filter((o) => o.status === 'Pending').length
  const confirmed = orders.filter((o) => o.status === 'Confirmed').length
  const completed = orders.filter((o) => o.status === 'Completed').length
  const cancelled = orders.filter((o) => o.status === 'Cancelled').length

  const formatPrice = (amount: number) =>
    `LKR ${amount.toLocaleString('en-LK')}`

  const updateStatus = (id: string, status: OrderStatus) => {
    setOrders((previous) =>
      previous.map((order) =>
        order.id === id ? { ...order, status } : order
      )
    )

    setSelectedOrder(null)
  }

  const statusStyle = (status: OrderStatus) => {
    const styles: Record<OrderStatus, string> = {
      Pending: 'bg-amber-500/10 text-amber-400',
      Confirmed: 'bg-blue-500/10 text-blue-400',
      Completed: 'bg-emerald-500/10 text-emerald-400',
      Cancelled: 'bg-red-500/10 text-red-400',
    }

    return styles[status]
  }

  const summary = [
    { title: 'Total Orders', value: orders.length, icon: ShoppingCart, color: 'text-violet-400', bg: 'bg-violet-500/10' },
    { title: 'Pending', value: pending, icon: Clock, color: 'text-amber-400', bg: 'bg-amber-500/10' },
    { title: 'Confirmed', value: confirmed, icon: Package, color: 'text-blue-400', bg: 'bg-blue-500/10' },
    { title: 'Completed', value: completed, icon: CheckCircle2, color: 'text-emerald-400', bg: 'bg-emerald-500/10' },
  ]

  return (
    <div className="space-y-7">

      {/* Header */}
      <section>
        <h1 className="text-2xl font-bold text-white sm:text-3xl">
          Orders Management
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Track customer orders and manage their fulfilment.
        </p>
      </section>

      {/* Demo Notice */}
      <div className="rounded-lg border border-blue-500/20 bg-blue-500/5 px-4 py-3">
        <p className="text-sm text-blue-300">
          Demonstration data: These sample orders are temporary.
          Real orders will be loaded from MongoDB after backend integration.
        </p>
      </div>

      {/* Summary */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summary.map((item) => {
          const Icon = item.icon

          return (
            <div key={item.title} className="rounded-xl border border-slate-800 bg-slate-950 p-5">
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-400">{item.title}</p>
                <div className={`rounded-lg p-2 ${item.bg}`}>
                  <Icon size={20} className={item.color} />
                </div>
              </div>
              <h2 className="mt-4 text-3xl font-bold text-white">{item.value}</h2>
            </div>
          )
        })}
      </section>

      {/* Orders Table */}
      <section className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">

        <div className="flex flex-col gap-4 border-b border-slate-800 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">Customer Orders</h2>
            <p className="mt-1 text-sm text-slate-400">
              View and manage customer purchases.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative">
              <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search orders..."
                className="w-full rounded-lg border border-slate-700 bg-slate-900 py-2.5 pl-10 pr-4 text-sm text-white outline-none placeholder:text-slate-500 focus:border-violet-500 sm:w-64"
              />
            </div>

            <div className="relative">
              <Filter size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <select
                value={filter}
                onChange={(event) => setFilter(event.target.value as OrderFilter)}
                className="w-full appearance-none rounded-lg border border-slate-700 bg-slate-900 py-2.5 pl-9 pr-4 text-sm text-white outline-none focus:border-violet-500 sm:w-40"
              >
                <option value="All">All Orders</option>
                <option value="Pending">Pending</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left">
            <thead className="bg-slate-900/70">
              <tr className="text-xs uppercase tracking-wider text-slate-400">
                <th className="px-5 py-4 font-medium">Order ID</th>
                <th className="px-5 py-4 font-medium">Customer</th>
                <th className="px-5 py-4 font-medium">Product</th>
                <th className="px-5 py-4 font-medium">Total</th>
                <th className="px-5 py-4 font-medium">Date</th>
                <th className="px-5 py-4 font-medium">Status</th>
                <th className="px-5 py-4 font-medium">Action</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-800">
              {filteredOrders.map((order) => (
                <tr key={order.id} className="transition hover:bg-slate-900/60">
                  <td className="px-5 py-4 text-sm font-semibold text-violet-400">
                    {order.id}
                  </td>

                  <td className="px-5 py-4">
                    <p className="text-sm font-medium text-white">{order.customer}</p>
                    <p className="mt-1 text-xs text-slate-500">{order.email}</p>
                  </td>

                  <td className="px-5 py-4">
                    <p className="text-sm text-white">{order.product}</p>
                    <p className="mt-1 text-xs text-slate-500">Qty: {order.quantity}</p>
                  </td>

                  <td className="px-5 py-4 text-sm font-medium text-white">
                    {formatPrice(order.total)}
                  </td>

                  <td className="px-5 py-4 text-sm text-slate-400">
                    {order.date}
                  </td>

                  <td className="px-5 py-4">
                    <span className={`rounded-full px-3 py-1 text-xs font-medium ${statusStyle(order.status)}`}>
                      {order.status}
                    </span>
                  </td>

                  <td className="px-5 py-4">
                    <button
                      onClick={() => setSelectedOrder(order)}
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
                  <td colSpan={7} className="py-12 text-center text-sm text-slate-400">
                    No matching orders found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-slate-800 px-5 py-4 text-xs text-slate-500">
          Showing {filteredOrders.length} of {orders.length} demonstration orders
          <span className="ml-3">Cancelled: {cancelled}</span>
        </div>
      </section>

      {/* Order Details Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-950 p-6 shadow-2xl">

            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Order Details</h2>
              <button onClick={() => setSelectedOrder(null)} className="text-slate-400 hover:text-white">
                <X size={22} />
              </button>
            </div>

            <div className="mt-6 space-y-4">
              <div>
                <p className="text-xs text-slate-500">Order ID</p>
                <p className="mt-1 font-semibold text-violet-400">{selectedOrder.id}</p>
              </div>

              <div>
                <p className="text-xs text-slate-500">Customer</p>
                <p className="mt-1 text-white">{selectedOrder.customer}</p>
                <p className="text-xs text-slate-400">{selectedOrder.email}</p>
              </div>

              <div>
                <p className="text-xs text-slate-500">Product</p>
                <p className="mt-1 text-white">{selectedOrder.product}</p>
                <p className="text-xs text-slate-400">Quantity: {selectedOrder.quantity}</p>
              </div>

              <div>
                <p className="text-xs text-slate-500">Order Total</p>
                <p className="mt-1 text-xl font-bold text-white">
                  {formatPrice(selectedOrder.total)}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">Current Status</p>
                <span className={`mt-2 inline-block rounded-full px-3 py-1 text-xs ${statusStyle(selectedOrder.status)}`}>
                  {selectedOrder.status}
                </span>
              </div>

              {selectedOrder.status !== 'Completed' &&
                selectedOrder.status !== 'Cancelled' && (
                  <div className="border-t border-slate-800 pt-4">
                    <p className="mb-3 text-sm font-medium text-white">
                      Update order status
                    </p>

                    <div className="grid grid-cols-2 gap-3">
                      {selectedOrder.status === 'Pending' && (
                        <button
                          onClick={() => updateStatus(selectedOrder.id, 'Confirmed')}
                          className="rounded-lg bg-blue-600 px-3 py-3 text-sm font-semibold text-white hover:bg-blue-700"
                        >
                          Confirm Order
                        </button>
                      )}

                      <button
                        onClick={() => updateStatus(selectedOrder.id, 'Completed')}
                        className="rounded-lg bg-emerald-600 px-3 py-3 text-sm font-semibold text-white hover:bg-emerald-700"
                      >
                        Complete Order
                      </button>

                      <button
                        onClick={() => updateStatus(selectedOrder.id, 'Cancelled')}
                        className="col-span-2 rounded-lg border border-red-500/30 px-3 py-3 text-sm font-semibold text-red-400 hover:bg-red-500/10"
                      >
                        Cancel Order
                      </button>
                    </div>
                  </div>
                )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default OrdersPage
