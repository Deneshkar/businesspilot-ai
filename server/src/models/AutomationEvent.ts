import { Schema, model, type InferSchemaType } from 'mongoose'

const automationEventSchema = new Schema(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: [
        'low_stock_alert',
        'new_order',
        'payment_recorded',
        'approval_requested',
        'daily_sales_summary',
        'pending_payment_reminder',
        'unusual_sales_alert',
        'pending_orders_alert',
        'overdue_payments_alert',
        'pending_approvals_alert',
      ],
      required: true,
    },
    deduplicationKey: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'delivered', 'failed'],
      default: 'pending',
    },
    payload: {
      type: Schema.Types.Mixed,
      default: {},
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastError: {
      type: String,
      trim: true,
    },
    deliveredAt: {
      type: Date,
    },
  },
  { timestamps: true }
)

automationEventSchema.index(
  { businessId: 1, type: 1, deduplicationKey: 1 },
  { unique: true }
)
automationEventSchema.index({ businessId: 1, createdAt: -1 })

export type AutomationEventDocument = InferSchemaType<
  typeof automationEventSchema
>

const AutomationEvent = model(
  'AutomationEvent',
  automationEventSchema
)

export default AutomationEvent