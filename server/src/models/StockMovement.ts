import { Schema, model, type InferSchemaType } from 'mongoose'

const stockMovementSchema = new Schema(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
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
    type: {
      type: String,
      enum: ['addition', 'deduction', 'adjustment'],
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
    },
    previousQuantity: {
      type: Number,
      required: true,
      min: 0,
    },
    newQuantity: {
      type: Number,
      required: true,
      min: 0,
    },
    reason: {
      type: String,
      required: true,
    },
    recordedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    notes: {
      type: String,
      trim: true,
    },
  },
  { timestamps: true }
)

stockMovementSchema.index({ businessId: 1, productId: 1 })
stockMovementSchema.index({ businessId: 1, createdAt: -1 })

export type StockMovementDocument = InferSchemaType<typeof stockMovementSchema>

const StockMovement = model('StockMovement', stockMovementSchema)

export default StockMovement