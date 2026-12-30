import { Schema, model, type InferSchemaType } from 'mongoose'

const businessMemorySchema = new Schema(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    key: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    value: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    category: {
      type: String,
      enum: ['preference', 'instruction', 'workflow'],
      default: 'preference',
      required: true,
    },
    confirmed: {
      type: Boolean,
      default: false,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    expiresAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
)

businessMemorySchema.index(
  { businessId: 1, key: 1 },
  { unique: true }
)
businessMemorySchema.index({ businessId: 1, confirmed: 1 })
businessMemorySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export type BusinessMemoryDocument = InferSchemaType<
  typeof businessMemorySchema
>

const BusinessMemory = model('BusinessMemory', businessMemorySchema)

export default BusinessMemory
