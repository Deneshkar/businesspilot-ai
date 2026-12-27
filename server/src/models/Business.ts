
import { Schema, model, Types, type InferSchemaType } from 'mongoose'

const businessSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 150,
    },

    businessType: {
      type: String,
      required: true,
      enum: ['electronics_retail'],
      default: 'electronics_retail',
    },

    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    email: {
      type: String,
      lowercase: true,
      trim: true,
    },

    phone: {
      type: String,
      trim: true,
    },

    address: {
      type: String,
      trim: true,
    },

    currency: {
      type: String,
      default: 'LKR',
      uppercase: true,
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

businessSchema.index({ ownerId: 1 })

export type BusinessDocument = InferSchemaType<typeof businessSchema>

const Business = model('Business', businessSchema)

export default Business
