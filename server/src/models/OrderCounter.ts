
import { Schema, model, type InferSchemaType } from 'mongoose'

const orderCounterSchema = new Schema(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
    },
    dateKey: {
      type: String,
      required: true,
    },
    sequence: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
)

orderCounterSchema.index(
  { businessId: 1, dateKey: 1 },
  { unique: true }
)

export type OrderCounterDocument = InferSchemaType<
  typeof orderCounterSchema
>

const OrderCounter = model('OrderCounter', orderCounterSchema)

export default OrderCounter
