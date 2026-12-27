
import { useMemo, useState } from 'react'
import {
  Package,
  Search,
  Plus,
  AlertTriangle,
  Boxes,
  TrendingUp,
  Filter,
  MoreHorizontal,
} from 'lucide-react'

type Product = {
  id: number
  name: string
  sku: string
  category: string
  price: number
  stock: number
  minimumStock: number
}

const demoProducts: Product[] = [
  {
    id: 1,
    name: 'Samsung Galaxy A55',
    sku: 'SAM-A55-001',
    category: 'Smartphones',
    price: 125000,
    stock: 18,
    minimumStock: 5,
  },
  {
    id: 2,
    name: 'Apple iPhone 15',
    sku: 'APL-IP15-001',
    category: 'Smartphones',
    price: 245000,
    stock: 3,
    minimumStock: 5,
  },
  {
    id: 3,
    name: 'Logitech Wireless Mouse',
    sku: 'LOG-M185-001',
    category: 'Accessories',
    price: 4500,
    stock: 25,
    minimumStock: 10,
  },
  {
    id: 4,
    name: 'HP Pavilion Laptop',
    sku: 'HP-PAV-001',
    category: 'Laptops',
    price: 285000,
    stock: 0,
    minimumStock: 3,
  },
  {
    id: 5,
    name: 'Samsung 24-inch Monitor',
    sku: 'SAM-MON-024',
    category: 'Monitors',
    price: 58000,
    stock: 7,
    minimumStock: 3,
  },
  {
    id: 6,
    name: 'Kingston 256GB SSD',
    sku: 'KIN-SSD-256',
    category: 'Storage',
    price: 18500,
    stock: 2,
    minimumStock: 5,
  },
]

type StockFilter = 'all' | 'in-stock' | 'low-stock' | 'out-of-stock'

function InventoryPage() {
  const [search, setSearch] = useState('')
  const [stockFilter, setStockFilter] = useState<StockFilter>('all')

  const filteredProducts = useMemo(() => {
    return demoProducts.filter((product) => {
      const matchesSearch =
        product.name.toLowerCase().includes(search.toLowerCase()) ||
        product.sku.toLowerCase().includes(search.toLowerCase()) ||
        product.category.toLowerCase().includes(search.toLowerCase())

      const matchesFilter =
        stockFilter === 'all' ||
        (stockFilter === 'in-stock' && product.stock > product.minimumStock) ||
        (stockFilter === 'low-stock' &&
          product.stock > 0 &&
          product.stock <= product.minimumStock) ||
        (stockFilter === 'out-of-stock' && product.stock === 0)

      return matchesSearch && matchesFilter
    })
  }, [search, stockFilter])

  const totalProducts = demoProducts.length
  const inStock = demoProducts.filter(
    (product) => product.stock > product.minimumStock
  ).length
  const lowStock = demoProducts.filter(
    (product) =>
      product.stock > 0 && product.stock <= product.minimumStock
  ).length
  const outOfStock = demoProducts.filter(
    (product) => product.stock === 0
  ).length

  const formatPrice = (price: number) =>
    `LKR ${price.toLocaleString('en-LK')}`

  const getStockStatus = (product: Product) => {
    if (product.stock === 0) {
      return {
        label: 'Out of stock',
        className: 'bg-red-500/10 text-red-400',
      }
    }

    if (product.stock <= product.minimumStock) {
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

  return (
    <div className="space-y-7">

      {/* Page Header */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            Inventory Management
          </h1>

          <p className="mt-2 text-sm text-slate-400">
            Monitor products, stock levels and inventory availability.
          </p>
        </div>

        <button
          disabled
          title="Product creation will be enabled after backend integration."
          className="flex cursor-not-allowed items-center justify-center gap-2 rounded-lg bg-violet-600/40 px-4 py-2.5 text-sm font-semibold text-white/60"
        >
          <Plus size={18} />
          Add Product
        </button>
      </section>

      {/* Demo Data Notice */}
      <div className="rounded-lg border border-blue-500/20 bg-blue-500/5 px-4 py-3">
        <p className="text-sm text-blue-300">
          Demonstration data: These products are sample records.
          Real inventory will be loaded from MongoDB later.
        </p>
      </div>

      {/* Summary Cards */}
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
                {card.value}
              </h2>
            </div>
          )
        })}
      </section>

      {/* Product Table */}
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

        {/* Responsive Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left">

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

              {filteredProducts.map((product) => {
                const status = getStockStatus(product)

                return (
                  <tr
                    key={product.id}
                    className="transition hover:bg-slate-900/60"
                  >
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-800">
                          <Package size={19} className="text-violet-400" />
                        </div>

                        <span className="text-sm font-medium text-white">
                          {product.name}
                        </span>
                      </div>
                    </td>

                    <td className="px-5 py-4 text-sm text-slate-400">
                      {product.sku}
                    </td>

                    <td className="px-5 py-4 text-sm text-slate-400">
                      {product.category}
                    </td>

                    <td className="px-5 py-4 text-sm font-medium text-white">
                      {formatPrice(product.price)}
                    </td>

                    <td className="px-5 py-4 text-sm text-white">
                      {product.stock} units
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${status.className}`}
                      >
                        {status.label}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <button
                        disabled
                        title="Product actions will be enabled after backend integration."
                        className="cursor-not-allowed text-slate-500"
                      >
                        <MoreHorizontal size={20} />
                      </button>
                    </td>
                  </tr>
                )
              })}

              {filteredProducts.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center">
                    <Package
                      size={30}
                      className="mx-auto text-slate-500"
                    />

                    <p className="mt-3 text-sm font-medium text-white">
                      No products found
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      Try changing your search or stock filter.
                    </p>
                  </td>
                </tr>
              )}

            </tbody>
          </table>
        </div>

        <div className="border-t border-slate-800 px-5 py-4">
          <p className="text-xs text-slate-500">
            Showing {filteredProducts.length} of {totalProducts} demonstration products
          </p>
        </div>

      </section>
    </div>
  )
}

export default InventoryPage
