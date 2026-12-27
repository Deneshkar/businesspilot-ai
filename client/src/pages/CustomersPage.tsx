
import { useMemo, useState } from 'react'
import {
  Users,
  Search,
  UserPlus,
  Mail,
  Phone,
  MapPin,
  ShoppingBag,
  Eye,
  X,
  UserRound,
} from 'lucide-react'

type Customer = {
  id: string
  name: string
  email: string
  phone: string
  location: string
  totalOrders: number
  totalSpent: number
  joinedDate: string
}

const demoCustomers: Customer[] = [
  {
    id: 'CUS-001',
    name: 'Kasun Perera',
    email: 'kasun@example.com',
    phone: '+94 77 123 4567',
    location: 'Colombo',
    totalOrders: 5,
    totalSpent: 450000,
    joinedDate: '2026-10-12',
  },
  {
    id: 'CUS-002',
    name: 'Nimal Fernando',
    email: 'nimal@example.com',
    phone: '+94 71 234 5678',
    location: 'Kandy',
    totalOrders: 3,
    totalSpent: 320000,
    joinedDate: '2026-11-05',
  },
  {
    id: 'CUS-003',
    name: 'Amali Silva',
    email: 'amali@example.com',
    phone: '+94 76 345 6789',
    location: 'Galle',
    totalOrders: 7,
    totalSpent: 625000,
    joinedDate: '2026-09-20',
  },
  {
    id: 'CUS-004',
    name: 'Ravindu Jayasuriya',
    email: 'ravindu@example.com',
    phone: '+94 75 456 7890',
    location: 'Batticaloa',
    totalOrders: 2,
    totalSpent: 85000,
    joinedDate: '2026-12-01',
  },
  {
    id: 'CUS-005',
    name: 'Tharushi Perera',
    email: 'tharushi@example.com',
    phone: '+94 72 567 8901',
    location: 'Negombo',
    totalOrders: 4,
    totalSpent: 275000,
    joinedDate: '2026-10-28',
  },
]

function CustomersPage() {
  const [customers] = useState(demoCustomers)
  const [search, setSearch] = useState('')
  const [selectedCustomer, setSelectedCustomer] =
    useState<Customer | null>(null)

  const filteredCustomers = useMemo(() => {
    const query = search.toLowerCase().trim()

    return customers.filter((customer) =>
      customer.name.toLowerCase().includes(query) ||
      customer.email.toLowerCase().includes(query) ||
      customer.id.toLowerCase().includes(query) ||
      customer.phone.includes(query) ||
      customer.location.toLowerCase().includes(query)
    )
  }, [customers, search])

  const totalOrders = customers.reduce(
    (total, customer) => total + customer.totalOrders,
    0
  )

  const totalRevenue = customers.reduce(
    (total, customer) => total + customer.totalSpent,
    0
  )

  const formatPrice = (amount: number) =>
    `LKR ${amount.toLocaleString('en-LK')}`

  const statistics = [
    {
      title: 'Total Customers',
      value: customers.length,
      icon: Users,
      color: 'text-violet-400',
      bg: 'bg-violet-500/10',
    },
    {
      title: 'Total Orders',
      value: totalOrders,
      icon: ShoppingBag,
      color: 'text-blue-400',
      bg: 'bg-blue-500/10',
    },
    {
      title: 'Customer Revenue',
      value: formatPrice(totalRevenue),
      icon: UserRound,
      color: 'text-emerald-400',
      bg: 'bg-emerald-500/10',
    },
  ]

  return (
    <div className="space-y-7">

      {/* Header */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            Customers Management
          </h1>

          <p className="mt-2 text-sm text-slate-400">
            Manage customer profiles and understand their purchase history.
          </p>
        </div>

        <button
          disabled
          title="Customer creation will be enabled after backend integration."
          className="flex cursor-not-allowed items-center justify-center gap-2 rounded-lg bg-violet-600/40 px-4 py-2.5 text-sm font-semibold text-white/60"
        >
          <UserPlus size={18} />
          Add Customer
        </button>
      </section>

      {/* Demo Notice */}
      <div className="rounded-lg border border-blue-500/20 bg-blue-500/5 px-4 py-3">
        <p className="text-sm text-blue-300">
          Demonstration data: These are sample customer records.
          Real customer information will be loaded from MongoDB later.
        </p>
      </div>

      {/* Statistics */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {statistics.map((stat) => {
          const Icon = stat.icon

          return (
            <div
              key={stat.title}
              className="rounded-xl border border-slate-800 bg-slate-950 p-5"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-slate-400">
                  {stat.title}
                </p>

                <div className={`rounded-lg p-2 ${stat.bg}`}>
                  <Icon size={20} className={stat.color} />
                </div>
              </div>

              <h2 className="mt-4 break-words text-2xl font-bold text-white">
                {stat.value}
              </h2>
            </div>
          )
        })}
      </section>

      {/* Customer Directory */}
      <section className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">

        <div className="flex flex-col gap-4 border-b border-slate-800 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Customer Directory
            </h2>

            <p className="mt-1 text-sm text-slate-400">
              View and search your registered customers.
            </p>
          </div>

          <div className="relative">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
            />

            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search customers..."
              className="w-full rounded-lg border border-slate-700 bg-slate-900 py-2.5 pl-10 pr-4 text-sm text-white outline-none placeholder:text-slate-500 focus:border-violet-500 sm:w-72"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-left">

            <thead className="bg-slate-900/70">
              <tr className="text-xs uppercase tracking-wider text-slate-400">
                <th className="px-5 py-4 font-medium">Customer</th>
                <th className="px-5 py-4 font-medium">Contact</th>
                <th className="px-5 py-4 font-medium">Location</th>
                <th className="px-5 py-4 font-medium">Orders</th>
                <th className="px-5 py-4 font-medium">Total Spent</th>
                <th className="px-5 py-4 font-medium">Action</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-800">
              {filteredCustomers.map((customer) => (
                <tr
                  key={customer.id}
                  className="transition hover:bg-slate-900/60"
                >
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-violet-500/10 text-sm font-semibold text-violet-400">
                        {customer.name
                          .split(' ')
                          .map((part) => part[0])
                          .slice(0, 2)
                          .join('')}
                      </div>

                      <div>
                        <p className="text-sm font-medium text-white">
                          {customer.name}
                        </p>

                        <p className="mt-1 text-xs text-slate-500">
                          {customer.id}
                        </p>
                      </div>
                    </div>
                  </td>

                  <td className="px-5 py-4">
                    <p className="text-sm text-white">
                      {customer.email}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      {customer.phone}
                    </p>
                  </td>

                  <td className="px-5 py-4 text-sm text-slate-400">
                    {customer.location}
                  </td>

                  <td className="px-5 py-4 text-sm text-white">
                    {customer.totalOrders}
                  </td>

                  <td className="px-5 py-4 text-sm font-medium text-white">
                    {formatPrice(customer.totalSpent)}
                  </td>

                  <td className="px-5 py-4">
                    <button
                      onClick={() => setSelectedCustomer(customer)}
                      className="flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 transition hover:bg-slate-800"
                    >
                      <Eye size={16} />
                      View
                    </button>
                  </td>
                </tr>
              ))}

              {filteredCustomers.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center">
                    <Users
                      size={30}
                      className="mx-auto text-slate-500"
                    />

                    <p className="mt-3 text-sm font-medium text-white">
                      No customers found
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      Try another customer name, email or location.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-slate-800 px-5 py-4">
          <p className="text-xs text-slate-500">
            Showing {filteredCustomers.length} of {customers.length} demonstration customers
          </p>
        </div>

      </section>

      {/* Customer Details Modal */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4">

          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-950 p-6 shadow-2xl">

            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">
                Customer Profile
              </h2>

              <button
                onClick={() => setSelectedCustomer(null)}
                className="text-slate-400 hover:text-white"
                aria-label="Close customer profile"
              >
                <X size={22} />
              </button>
            </div>

            <div className="mt-6 flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-violet-600/20 text-lg font-bold text-violet-400">
                {selectedCustomer.name
                  .split(' ')
                  .map((part) => part[0])
                  .slice(0, 2)
                  .join('')}
              </div>

              <div>
                <h3 className="font-semibold text-white">
                  {selectedCustomer.name}
                </h3>

                <p className="mt-1 text-xs text-slate-500">
                  {selectedCustomer.id}
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-4 border-t border-slate-800 pt-5">

              <div className="flex items-center gap-3">
                <Mail size={18} className="text-slate-400" />
                <span className="text-sm text-slate-300">
                  {selectedCustomer.email}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <Phone size={18} className="text-slate-400" />
                <span className="text-sm text-slate-300">
                  {selectedCustomer.phone}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <MapPin size={18} className="text-slate-400" />
                <span className="text-sm text-slate-300">
                  {selectedCustomer.location}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <ShoppingBag size={18} className="text-slate-400" />
                <span className="text-sm text-slate-300">
                  {selectedCustomer.totalOrders} orders
                </span>
              </div>

            </div>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-slate-900 p-4">
                <p className="text-xs text-slate-500">Total Spent</p>

                <p className="mt-2 text-lg font-bold text-emerald-400">
                  {formatPrice(selectedCustomer.totalSpent)}
                </p>
              </div>

              <div className="rounded-lg bg-slate-900 p-4">
                <p className="text-xs text-slate-500">Customer Since</p>

                <p className="mt-2 text-sm font-semibold text-white">
                  {selectedCustomer.joinedDate}
                </p>
              </div>
            </div>

            <button
              onClick={() => setSelectedCustomer(null)}
              className="mt-6 w-full rounded-lg border border-slate-700 px-4 py-3 text-sm font-medium text-slate-300 transition hover:bg-slate-800"
            >
              Close Profile
            </button>

          </div>
        </div>
      )}

    </div>
  )
}

export default CustomersPage
