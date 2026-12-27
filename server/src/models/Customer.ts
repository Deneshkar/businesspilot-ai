
import { Schema, model, type InferSchemaType } from 'mongoose'

const customerSchema = new Schema(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 150,
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 30,
    },
    address: {
      type: String,
      trim: true,
      maxlength: 300,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
)

customerSchema.index({ businessId: 1, createdAt: -1 })
customerSchema.index({ businessId: 1, email: 1 })

export type CustomerDocument = InferSchemaType<typeof customerSchema>

const Customer = model('Customer', customerSchema)

export default Customer
