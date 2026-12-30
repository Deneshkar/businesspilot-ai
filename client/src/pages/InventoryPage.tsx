
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Package,
  Search,
  Plus,
  AlertTriangle,
  Boxes,
  TrendingUp,
  Filter,
  Pencil,
  Trash2,
  RefreshCw,
  X,
} from 'lucide-react'

import { PERMISSIONS } from '../config/permissions'
import { usePermissions } from '../context/PermissionContext'
import PermissionGuard from '../components/PermissionGuard'
import { getApiErrorMessage } from '../services/api'
import {
  getProducts,
  createProduct,
  updateProduct,
  updateProductStock,
  deleteProduct,
  type Product,
  type CreateProductData,
} from '../services/inventoryService'

type StockFilter = 'all' | 'in-stock' | 'low-stock' | 'out-of-stock'

const emptyForm: CreateProductData = {
  name: '',
  sku: '',
  category: '',
  brand: '',
  purchasePrice: 0,
  sellingPrice: 0,
  quantity: 0,
  lowStockThreshold: 5,
  description: '',
}

function InventoryPage() {
  const { hasPermission } = usePermissions()
  const [products, setProducts] = useState<Product[]>([])
  const [search, setSearch] = useState('')
  const [stockFilter, setStockFilter] = useState<StockFilter>('all')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [showForm, setShowForm] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [form, setForm] = useState<CreateProductData>(emptyForm)

  const [stockProduct, setStockProduct] = useState<Product | null>(null)
  const [stockQuantity, setStockQuantity] = useState(0)
  const [stockReason, setStockReason] = useState('Manual stock adjustment')

  const [archiveProduct, setArchiveProduct] = useState<Product | null>(null)

  const loadProducts = async () => {
    try {
      setLoading(true)
      setError('')
      const data = await getProducts()
      setProducts(data)
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Unable to load inventory.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadProducts()
  }, [])

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const searchText = search.toLowerCase()

      const matchesSearch =
        product.name.toLowerCase().includes(searchText) ||
        product.sku.toLowerCase().includes(searchText) ||
        product.category.toLowerCase().includes(searchText) ||
        (product.brand || '').toLowerCase().includes(searchText)

      const matchesFilter =
        stockFilter === 'all' ||
        (stockFilter === 'in-stock' &&
          product.quantity > product.lowStockThreshold) ||
        (stockFilter === 'low-stock' &&
          product.quantity > 0 &&
          product.quantity <= product.lowStockThreshold) ||
        (stockFilter === 'out-of-stock' && product.quantity === 0)

      return matchesSearch && matchesFilter
    })
  }, [products, search, stockFilter])

  const totalProducts = products.length
  const inStock = products.filter(
    (product) => product.quantity > product.lowStockThreshold
  ).length
  const lowStock = products.filter(
    (product) =>
      product.quantity > 0 &&
      product.quantity <= product.lowStockThreshold
  ).length
  const outOfStock = products.filter(
    (product) => product.quantity === 0
  ).length

  const formatPrice = (price: number) =>
    `LKR ${price.toLocaleString('en-LK')}`

  const getStockStatus = (product: Product) => {
    if (product.quantity === 0) {
      return {
        label: 'Out of stock',
        className: 'bg-red-500/10 text-red-400',
      }
    }

    if (product.quantity <= product.lowStockThreshold) {
      return {
        label: 'Low stock',
        className: 'bg-amber-500/10 text-amber-400',
      }
    }

    return {
      label: 'In stock',
      className: 'bg-emerald-500/10 text-emerald-400',
    }
  }

  const showMessage = (message: string) => {
    setSuccess(message)
    setError('')
    window.setTimeout(() => setSuccess(''), 3000)
  }

  const openAddForm = () => {
    setEditingProduct(null)
    setForm(emptyForm)
    setShowForm(true)
    setError('')
  }

  const openEditForm = (product: Product) => {
    setEditingProduct(product)
    setForm({
      name: product.name,
      sku: product.sku,
      category: product.category,
      brand: product.brand || '',
      purchasePrice: product.purchasePrice,
      sellingPrice: product.sellingPrice,
      quantity: product.quantity,
      lowStockThreshold: product.lowStockThreshold,
      description: product.description || '',
    })
    setShowForm(true)
    setError('')
  }

  const handleFormSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    try {
      setSaving(true)
      setError('')

      if (editingProduct) {
        await updateProduct(editingProduct._id, form)
        showMessage('Product updated successfully.')
      } else {
        await createProduct(form)
        showMessage('Product added successfully.')
      }

      setShowForm(false)
      setEditingProduct(null)
      setForm(emptyForm)
      await loadProducts()
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Unable to save product.'))
    } finally {
      setSaving(false)
    }
  }

  const handleStockUpdate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (!stockProduct) return

    try {
      setSaving(true)
      setError('')

      await updateProductStock(
        stockProduct._id,
        stockQuantity,
        stockReason.trim() || 'Manual stock adjustment'
      )

      setStockProduct(null)
      showMessage('Stock quantity updated successfully.')
      await loadProducts()
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Unable to update stock.'))
    } finally {
      setSaving(false)
    }
  }

  const handleArchive = async () => {
    if (!archiveProduct) return

    try {
      setSaving(true)
      setError('')

      await deleteProduct(archiveProduct._id)

      setArchiveProduct(null)
      showMessage('Product archived successfully.')
      await loadProducts()
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Unable to archive product.'))
    } finally {
      setSaving(false)
    }
  }

  const summaryCards = [
    {
      title: 'Total Products',
      value: totalProducts,
      icon: Package,
      color: 'text-violet-400',
      background: 'bg-violet-500/10',
    },
    {
      title: 'In Stock',
      value: inStock,
      icon: Boxes,
      color: 'text-emerald-400',
      background: 'bg-emerald-500/10',
    },
    {
      title: 'Low Stock',
      value: lowStock,
      icon: AlertTriangle,
      color: 'text-amber-400',
      background: 'bg-amber-500/10',
    },
    {
      title: 'Out of Stock',
      value: outOfStock,
      icon: TrendingUp,
      color: 'text-red-400',
      background: 'bg-red-500/10',
    },
  ]

  const canManageInventory =
    hasPermission(PERMISSIONS.INVENTORY_UPDATE) ||
    hasPermission(PERMISSIONS.INVENTORY_ADJUST_STOCK) ||
    hasPermission(PERMISSIONS.INVENTORY_DELETE)

  return (
    <div className="space-y-7">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            Inventory Management
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Monitor products, stock levels and inventory availability.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => void loadProducts()}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2.5 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw size={17} />
            Refresh
          </button>

          <PermissionGuard permission={PERMISSIONS.INVENTORY_CREATE}>
            <button
              onClick={openAddForm}
              className="flex items-center justify-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
            >
              <Plus size={18} />
              Add Product
            </button>
          </PermissionGuard>
        </div>
      </section>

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

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map((card) => {
          const Icon = card.icon

          return (
            <div
              key={card.title}
              className="rounded-xl border border-slate-800 bg-slate-950 p-5"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-400">{card.title}</p>
                <div className={`rounded-lg p-2 ${card.background}`}>
                  <Icon size={20} className={card.color} />
                </div>
              </div>
              <h2 className="mt-4 text-3xl font-bold text-white">
                {loading ? '—' : card.value}
              </h2>
            </div>
          )
        })}
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
        <div className="flex flex-col gap-4 border-b border-slate-800 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Product Inventory
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Manage and monitor your available products.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search products..."
                className="w-full rounded-lg border border-slate-700 bg-slate-900 py-2.5 pl-10 pr-4 text-sm text-white outline-none placeholder:text-slate-500 focus:border-violet-500 sm:w-64"
              />
            </div>

            <div className="relative">
              <Filter
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <select
                value={stockFilter}
                onChange={(event) =>
                  setStockFilter(event.target.value as StockFilter)
                }
                className="w-full appearance-none rounded-lg border border-slate-700 bg-slate-900 py-2.5 pl-9 pr-4 text-sm text-white outline-none focus:border-violet-500 sm:w-44"
              >
                <option value="all">All Products</option>
                <option value="in-stock">In Stock</option>
                <option value="low-stock">Low Stock</option>
                <option value="out-of-stock">Out of Stock</option>
              </select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[950px] text-left">
            <thead className="bg-slate-900/70">
              <tr className="text-xs uppercase tracking-wider text-slate-400">
                <th className="px-5 py-4 font-medium">Product</th>
                <th className="px-5 py-4 font-medium">SKU</th>
                <th className="px-5 py-4 font-medium">Category</th>
                <th className="px-5 py-4 font-medium">Price</th>
                <th className="px-5 py-4 font-medium">Stock</th>
                <th className="px-5 py-4 font-medium">Status</th>
                <th className="px-5 py-4 font-medium">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-sm text-slate-400">
                    Loading inventory...
                  </td>
                </tr>
              ) : (
                <>
                  {filteredProducts.map((product) => {
                    const status = getStockStatus(product)

                    return (
                      <tr
                        key={product._id}
                        className="transition hover:bg-slate-900/60"
                      >
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-800">
                              <Package size={19} className="text-violet-400" />
                            </div>
                            <div>
                              <p className="text-sm font-medium text-white">
                                {product.name}
                              </p>
                              {product.brand && (
                                <p className="mt-1 text-xs text-slate-500">
                                  {product.brand}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="px-5 py-4 text-sm text-slate-400">
                          {product.sku}
                        </td>
                        <td className="px-5 py-4 text-sm text-slate-400">
                          {product.category}
                        </td>
                        <td className="px-5 py-4 text-sm font-medium text-white">
                          {formatPrice(product.sellingPrice)}
                        </td>
                        <td className="px-5 py-4 text-sm text-white">
                          {product.quantity} units
                        </td>
                        <td className="px-5 py-4">
                          <span className={`rounded-full px-3 py-1 text-xs font-medium ${status.className}`}>
                            {status.label}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          {canManageInventory ? (
                            <div className="flex items-center gap-3">
                              <PermissionGuard
                                permission={PERMISSIONS.INVENTORY_UPDATE}
                              >
                                <button
                                  title="Edit product"
                                  onClick={() => openEditForm(product)}
                                  className="text-slate-400 hover:text-violet-400"
                                >
                                  <Pencil size={17} />
                                </button>
                              </PermissionGuard>

                              <PermissionGuard
                                permission={
                                  PERMISSIONS.INVENTORY_ADJUST_STOCK
                                }
                              >
                                <button
                                  title="Update stock"
                                  onClick={() => {
                                    setStockProduct(product)
                                    setStockQuantity(product.quantity)
                                    setStockReason(
                                      'Manual stock adjustment'
                                    )
                                  }}
                                  className="text-slate-400 hover:text-emerald-400"
                                >
                                  <Boxes size={17} />
                                </button>
                              </PermissionGuard>

                              <PermissionGuard
                                permission={PERMISSIONS.INVENTORY_DELETE}
                              >
                                <button
                                  title="Archive product"
                                  onClick={() => setArchiveProduct(product)}
                                  className="text-slate-400 hover:text-red-400"
                                >
                                  <Trash2 size={17} />
                                </button>
                              </PermissionGuard>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-500">
                              View only
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  })}

                  {filteredProducts.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-5 py-12 text-center">
                        <Package size={30} className="mx-auto text-slate-500" />
                        <p className="mt-3 text-sm font-medium text-white">
                          No products found
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Add a product or change your search and stock filter.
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
            Showing {filteredProducts.length} of {totalProducts} products
          </p>
        </div>
      </section>

      {/* Add/Edit Product Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4">
          <div className="my-auto w-full max-w-2xl rounded-xl border border-slate-700 bg-slate-950 p-6">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-bold text-white">
                {editingProduct ? 'Edit Product' : 'Add New Product'}
              </h2>
              <button
                onClick={() => setShowForm(false)}
                className="text-slate-400 hover:text-white"
              >
                <X size={21} />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                {([
                  ['name', 'Product name', 'text'],
                  ['sku', 'SKU', 'text'],
                  ['category', 'Category', 'text'],
                  ['brand', 'Brand', 'text'],
                  ['purchasePrice', 'Purchase price (LKR)', 'number'],
                  ['sellingPrice', 'Selling price (LKR)', 'number'],
                  ['quantity', 'Stock quantity', 'number'],
                  ['lowStockThreshold', 'Low stock threshold', 'number'],
                ] as const).map(([field, label, type]) => (
                  <label key={field} className="block">
                    <span className="mb-2 block text-sm text-slate-300">
                      {label}
                    </span>
                    <input
                      type={type}
                      required={!['brand'].includes(field)}
                      min={type === 'number' ? 0 : undefined}
                      step={type === 'number' ? 'any' : undefined}
                      value={form[field]}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          [field]:
                            type === 'number'
                              ? Number(event.target.value)
                              : event.target.value,
                        })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white outline-none focus:border-violet-500"
                    />
                  </label>
                ))}
              </div>

              <label className="block">
                <span className="mb-2 block text-sm text-slate-300">
                  Description
                </span>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(event) =>
                    setForm({ ...form, description: event.target.value })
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
                  {saving ? 'Saving...' : editingProduct ? 'Save Changes' : 'Add Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Update Modal */}
      {stockProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleStockUpdate}
            className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-950 p-6"
          >
            <h2 className="text-xl font-bold text-white">Update Stock</h2>
            <p className="mt-2 text-sm text-slate-400">
              {stockProduct.name}
            </p>

            <label className="mt-5 block text-sm text-slate-300">
              New stock quantity
              <input
                type="number"
                min="0"
                required
                value={stockQuantity}
                onChange={(event) =>
                  setStockQuantity(Number(event.target.value))
                }
                className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-3 text-white outline-none focus:border-violet-500"
              />
            </label>

            <label className="mt-4 block text-sm text-slate-300">
              Reason
              <input
                type="text"
                required
                maxLength={200}
                value={stockReason}
                onChange={(event) =>
                  setStockReason(event.target.value)
                }
                placeholder="e.g. Stocktake, damaged goods, received supplier order"
                className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-3 text-white outline-none focus:border-violet-500"
              />
            </label>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setStockProduct(null)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {saving ? 'Updating...' : 'Update Stock'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Archive Confirmation */}
      {archiveProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-950 p-6">
            <h2 className="text-xl font-bold text-white">Archive Product?</h2>
            <p className="mt-3 text-sm text-slate-400">
              Are you sure you want to archive {archiveProduct.name}? It will no longer appear in active inventory.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => setArchiveProduct(null)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300"
              >
                Cancel
              </button>
              <button
                onClick={() => void handleArchive()}
                disabled={saving}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {saving ? 'Archiving...' : 'Archive'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default InventoryPage
