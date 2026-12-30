
import { Schema, model, type InferSchemaType } from 'mongoose'

const productSchema = new Schema(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    sku: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
    },
    brand: {
      type: String,
      trim: true,
    },
    purchasePrice: {
      type: Number,
      required: true,
      min: 0,
    },
    sellingPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    lowStockThreshold: {
      type: Number,
      default: 5,
      min: 0,
    },
    description: {
      type: String,
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    stockHistory: [
      {
        type: Schema.Types.ObjectId,
        ref: 'StockMovement',
      },
    ],
  },
  {
    timestamps: true,
  }
)

productSchema.index(
  { businessId: 1, sku: 1 },
  { unique: true }
)

productSchema.index({ businessId: 1, category: 1 })

export type ProductDocument = InferSchemaType<typeof productSchema>

const Product = model('Product', productSchema)

export default Product
