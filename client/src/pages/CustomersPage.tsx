
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Users,
  Search,
  UserPlus,
  Mail,
  Phone,
  MapPin,
  Eye,
  X,
  UserRound,
  Pencil,
  Trash2,
  RefreshCw,
} from 'lucide-react'

import { PERMISSIONS } from '../config/permissions'
import PermissionGuard from '../components/PermissionGuard'
import { getApiErrorMessage } from '../services/api'
import {
  getCustomers,
  createCustomer,
  updateCustomer,
  deleteCustomer,
  type Customer,
  type CreateCustomerData,
} from '../services/customerService'

const emptyForm: CreateCustomerData = {
  name: '',
  email: '',
  phone: '',
  address: '',
  notes: '',
}

function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [selectedCustomer, setSelectedCustomer] =
    useState<Customer | null>(null)

  const [showForm, setShowForm] = useState(false)
  const [editingCustomer, setEditingCustomer] =
    useState<Customer | null>(null)
  const [form, setForm] = useState<CreateCustomerData>(emptyForm)

  const [archiveCustomer, setArchiveCustomer] =
    useState<Customer | null>(null)

  const loadCustomers = async () => {
    try {
      setLoading(true)
      setError('')

      const data = await getCustomers()
      setCustomers(data)
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(err, 'Unable to load customers. Please try again.')
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadCustomers()
  }, [])

  const filteredCustomers = useMemo(() => {
    const query = search.toLowerCase().trim()

    return customers.filter((customer) =>
      customer.name.toLowerCase().includes(query) ||
      (customer.email || '').toLowerCase().includes(query) ||
      (customer.phone || '').toLowerCase().includes(query) ||
      (customer.address || '').toLowerCase().includes(query) ||
      customer._id.toLowerCase().includes(query)
    )
  }, [customers, search])

  const showMessage = (message: string) => {
    setSuccess(message)
    setError('')
    window.setTimeout(() => setSuccess(''), 3000)
  }

  const openAddForm = () => {
    setEditingCustomer(null)
    setForm(emptyForm)
    setError('')
    setShowForm(true)
  }

  const openEditForm = (customer: Customer) => {
    setEditingCustomer(customer)
    setForm({
      name: customer.name,
      email: customer.email || '',
      phone: customer.phone || '',
      address: customer.address || '',
      notes: customer.notes || '',
    })
    setSelectedCustomer(null)
    setError('')
    setShowForm(true)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    try {
      setSaving(true)
      setError('')

      const cleanedData: CreateCustomerData = {
        name: form.name.trim(),
        email: form.email?.trim() || undefined,
        phone: form.phone?.trim() || undefined,
        address: form.address?.trim() || undefined,
        notes: form.notes?.trim() || undefined,
      }

      if (editingCustomer) {
        await updateCustomer(editingCustomer._id, cleanedData)
        showMessage('Customer updated successfully.')
      } else {
        await createCustomer(cleanedData)
        showMessage('Customer added successfully.')
      }

      setShowForm(false)
      setEditingCustomer(null)
      setForm(emptyForm)

      await loadCustomers()
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(
          err,
          'Unable to save customer. Please check the information.'
        )
      )
    } finally {
      setSaving(false)
    }
  }

  const handleArchive = async () => {
    if (!archiveCustomer) return

    try {
      setSaving(true)
      setError('')

      await deleteCustomer(archiveCustomer._id)

      setArchiveCustomer(null)
      showMessage('Customer archived successfully.')

      await loadCustomers()
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(err, 'Unable to archive customer.')
      )
    } finally {
      setSaving(false)
    }
  }

  const statistics = [
    {
      title: 'Total Customers',
      value: customers.length,
      icon: Users,
      color: 'text-violet-400',
      bg: 'bg-violet-500/10',
    },
    {
      title: 'Customer Records',
      value: customers.length,
      icon: UserRound,
      color: 'text-blue-400',
      bg: 'bg-blue-500/10',
    },
    {
      title: 'Registered Customers',
      value: customers.length,
      icon: UserPlus,
      color: 'text-emerald-400',
      bg: 'bg-emerald-500/10',
    },
  ]

  const formatDate = (date: string) =>
    new Date(date).toLocaleDateString('en-LK', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })

  return (
    <div className="space-y-7">
      {/* Header */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            Customers Management
          </h1>

          <p className="mt-2 text-sm text-slate-400">
            Manage customer profiles and contact information.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => void loadCustomers()}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2.5 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw size={17} />
            Refresh
          </button>

          <PermissionGuard permission={PERMISSIONS.CUSTOMERS_CREATE}>
            <button
              onClick={openAddForm}
              className="flex items-center justify-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
            >
              <UserPlus size={18} />
              Add Customer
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
                <p className="text-sm text-slate-400">{stat.title}</p>

                <div className={`rounded-lg p-2 ${stat.bg}`}>
                  <Icon size={20} className={stat.color} />
                </div>
              </div>

              <h2 className="mt-4 text-2xl font-bold text-white">
                {loading ? '—' : stat.value}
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
                <th className="px-5 py-4 font-medium">Address</th>
                <th className="px-5 py-4 font-medium">Joined Date</th>
                <th className="px-5 py-4 font-medium">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center text-sm text-slate-400">
                    Loading customers...
                  </td>
                </tr>
              ) : (
                <>
                  {filteredCustomers.map((customer) => (
                    <tr
                      key={customer._id}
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
                              {customer._id.slice(-8).toUpperCase()}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <p className="text-sm text-white">
                          {customer.email || 'No email'}
                        </p>

                        <p className="mt-1 text-xs text-slate-500">
                          {customer.phone || 'No phone'}
                        </p>
                      </td>

                      <td className="px-5 py-4 text-sm text-slate-400">
                        {customer.address || 'Not provided'}
                      </td>

                      <td className="px-5 py-4 text-sm text-slate-400">
                        {formatDate(customer.createdAt)}
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => setSelectedCustomer(customer)}
                            title="View customer"
                            className="text-slate-400 hover:text-violet-400"
                          >
                            <Eye size={18} />
                          </button>

                          <PermissionGuard
                            permission={PERMISSIONS.CUSTOMERS_UPDATE}
                          >
                            <button
                              onClick={() => openEditForm(customer)}
                              title="Edit customer"
                              className="text-slate-400 hover:text-blue-400"
                            >
                              <Pencil size={18} />
                            </button>
                          </PermissionGuard>

                          <PermissionGuard
                            permission={PERMISSIONS.CUSTOMERS_DELETE}
                          >
                            <button
                              onClick={() => setArchiveCustomer(customer)}
                              title="Archive customer"
                              className="text-slate-400 hover:text-red-400"
                            >
                              <Trash2 size={18} />
                            </button>
                          </PermissionGuard>
                        </div>
                      </td>
                    </tr>
                  ))}

                  {filteredCustomers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-5 py-12 text-center">
                        <Users size={30} className="mx-auto text-slate-500" />

                        <p className="mt-3 text-sm font-medium text-white">
                          No customers found
                        </p>

                        <p className="mt-1 text-xs text-slate-500">
                          Add a customer or try another search.
                        </p>
                      </td>
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-slate-800 px-5 py-4">
          <p className="text-xs text-slate-500">
            Showing {filteredCustomers.length} of {customers.length} customers
          </p>
        </div>
      </section>

      {/* Add / Edit Customer Modal */}
      {showForm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/70 p-4">
          <div className="my-auto w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-950 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">
                {editingCustomer ? 'Edit Customer' : 'Add New Customer'}
              </h2>

              <button
                onClick={() => setShowForm(false)}
                className="text-slate-400 hover:text-white"
              >
                <X size={22} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {([
                ['name', 'Customer name', 'text'],
                ['email', 'Email address', 'email'],
                ['phone', 'Phone number', 'tel'],
                ['address', 'Address', 'text'],
              ] as const).map(([field, label, type]) => (
                <label key={field} className="block">
                  <span className="mb-2 block text-sm text-slate-300">
                    {label}
                  </span>

                  <input
                    type={type}
                    required={field === 'name'}
                    value={form[field] || ''}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        [field]: event.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white outline-none focus:border-violet-500"
                  />
                </label>
              ))}

              <label className="block">
                <span className="mb-2 block text-sm text-slate-300">
                  Notes
                </span>

                <textarea
                  rows={3}
                  value={form.notes || ''}
                  onChange={(event) =>
                    setForm({ ...form, notes: event.target.value })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white outline-none focus:border-violet-500"
                />
              </label>

              {error && (
                <p className="rounded-lg bg-red-500/10 p-3 text-sm text-red-400">
                  {error}
                </p>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                >
                  {saving
                    ? 'Saving...'
                    : editingCustomer
                      ? 'Save Changes'
                      : 'Add Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
                  Customer ID: {selectedCustomer._id}
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-4 border-t border-slate-800 pt-5">
              <div className="flex items-center gap-3">
                <Mail size={18} className="text-slate-400" />
                <span className="text-sm text-slate-300">
                  {selectedCustomer.email || 'No email provided'}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <Phone size={18} className="text-slate-400" />
                <span className="text-sm text-slate-300">
                  {selectedCustomer.phone || 'No phone provided'}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <MapPin size={18} className="text-slate-400" />
                <span className="text-sm text-slate-300">
                  {selectedCustomer.address || 'No address provided'}
                </span>
              </div>
            </div>

            {selectedCustomer.notes && (
              <div className="mt-5 rounded-lg bg-slate-900 p-4">
                <p className="text-xs text-slate-500">Notes</p>
                <p className="mt-2 text-sm text-slate-300">
                  {selectedCustomer.notes}
                </p>
              </div>
            )}

            <div className="mt-6 rounded-lg bg-slate-900 p-4">
              <p className="text-xs text-slate-500">Customer Since</p>
              <p className="mt-2 text-sm font-semibold text-white">
                {formatDate(selectedCustomer.createdAt)}
              </p>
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

      {/* Archive Confirmation */}
      {archiveCustomer && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-950 p-6">
            <h2 className="text-xl font-bold text-white">
              Archive Customer?
            </h2>

            <p className="mt-3 text-sm text-slate-400">
              Are you sure you want to archive {archiveCustomer.name}?
              This customer will no longer appear in the active customer list.
            </p>

            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => setArchiveCustomer(null)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300"
              >
                Cancel
              </button>

              <button
                onClick={() => void handleArchive()}
                disabled={saving}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {saving ? 'Archiving...' : 'Archive Customer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default CustomersPage
