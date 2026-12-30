import { Schema, model, type InferSchemaType } from 'mongoose'

const ALERT_TYPES = [
  'low_stock',
  'unusual_sales',
  'pending_orders',
  'overdue_payments',
  'pending_approvals',
] as const

export type AlertType = (typeof ALERT_TYPES)[number]

const businessAlertSchema = new Schema(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ALERT_TYPES,
      required: true,
    },
    severity: {
      type: String,
      enum: ['info', 'warning', 'critical'],
      default: 'warning',
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    explanation: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    recommendedAction: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    deduplicationKey: {
      type: String,
      required: true,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
    status: {
      type: String,
      enum: ['active', 'acknowledged', 'resolved'],
      default: 'active',
    },
    detectedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
)

businessAlertSchema.index(
  { businessId: 1, type: 1, deduplicationKey: 1 },
  { unique: true }
)
businessAlertSchema.index({ businessId: 1, createdAt: -1 })

export type BusinessAlertDocument = InferSchemaType<
  typeof businessAlertSchema
>

const BusinessAlert = model('BusinessAlert', businessAlertSchema)

export default BusinessAlert
