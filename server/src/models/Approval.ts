
import { Schema, model, type InferSchemaType } from 'mongoose'

const approvalSchema = new Schema(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },

    requestedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    type: {
      type: String,
      enum: ['inventory_stock_adjustment', 'order_status_change'],
      required: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },

    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },

    risk: {
      type: String,
      enum: ['low', 'medium', 'high'],
      required: true,
    },

    payload: {
      type: Schema.Types.Mixed,
      required: true,
    },

    status: {
      type: String,
      enum: [
        'pending',
        'approved',
        'processing',
        'executed',
        'rejected',
        'failed',
        'expired',
      ],
      default: 'pending',
      required: true,
    },

    executionResult: {
      type: String,
      default: null,
    },

    reviewedAt: {
      type: Date,
      default: null,
    },

    executedAt: {
      type: Date,
      default: null,
    },

    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
  }
)

approvalSchema.index({ businessId: 1, status: 1, createdAt: -1 })
approvalSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export type ApprovalDocument = InferSchemaType<typeof approvalSchema>

const Approval = model('Approval', approvalSchema)

export default Approval
