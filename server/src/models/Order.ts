
import { Schema, model, type InferSchemaType } from 'mongoose'

const orderItemSchema = new Schema(
  {
    productId: {
      type: Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    productName: {
      type: String,
      required: true,
    },
    sku: {
      type: String,
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
)

const paymentSchema = new Schema(
  {
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
    method: {
      type: String,
      enum: ['cash', 'card', 'bank_transfer'],
      required: true,
    },
    reference: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    recordedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    paidAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
)

const orderSchema = new Schema(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
    },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: 'Customer',
      required: true,
    },
    orderNumber: {
      type: String,
      required: true,
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (items: unknown[]) => items.length > 0,
        message: 'An order must contain at least one item',
      },
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    amountPaid: {
      type: Number,
      default: 0,
      min: 0,
    },
    payments: {
      type: [paymentSchema],
      default: [],
    },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'completed', 'cancelled'],
      default: 'pending',
    },
    paymentStatus: {
      type: String,
      enum: ['unpaid', 'partially_paid', 'paid', 'refunded'],
      default: 'unpaid',
    },
    statusHistory: {
      type: [
        {
          status: {
            type: String,
            enum: ['pending', 'confirmed', 'completed', 'cancelled'],
            required: true,
          },
          changedBy: {
            type: Schema.Types.ObjectId,
            ref: 'User',
          },
          changedAt: {
            type: Date,
            default: Date.now,
          },
          note: {
            type: String,
            trim: true,
          },
        },
      ],
      default: [],
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
  },
  { timestamps: true }
)

orderSchema.index(
  { businessId: 1, orderNumber: 1 },
  { unique: true }
)

orderSchema.index({ businessId: 1, createdAt: -1 })
orderSchema.index({ businessId: 1, 'payments.paidAt': 1 })

export type OrderDocument = InferSchemaType<typeof orderSchema>

const Order = model('Order', orderSchema)

export default Order
