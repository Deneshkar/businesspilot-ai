
import { Schema, model, type InferSchemaType } from 'mongoose'

const aiActivitySchema = new Schema(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },

    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },

    status: {
      type: String,
      enum: ['success', 'failed', 'pending'],
      required: true,
    },
  },
  {
    timestamps: true,
  }
)

aiActivitySchema.index({ businessId: 1, createdAt: -1 })

export type AIActivityDocument = InferSchemaType<
  typeof aiActivitySchema
>

const AIActivity = model('AIActivity', aiActivitySchema)

export default AIActivity
