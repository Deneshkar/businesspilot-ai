import { Schema, model, type InferSchemaType } from 'mongoose'

export const ANOMALY_TYPES = [
  'sales_spike',
  'sales_drop',
  'payment_unusual',
  'inventory_movement',
  'order_activity',
] as const

export type AnomalyType = (typeof ANOMALY_TYPES)[number]

export const ANOMALY_SEVERITIES = [
  'low',
  'medium',
  'high',
  'critical',
] as const

export type AnomalySeverity = (typeof ANOMALY_SEVERITIES)[number]

const businessAnomalySchema = new Schema(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ANOMALY_TYPES,
      required: true,
    },
    severity: {
      type: String,
      enum: ANOMALY_SEVERITIES,
      default: 'medium',
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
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
      maxlength: 1500,
      default: null,
    },
    recommendedAction: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null,
    },
    evidence: {
      type: Schema.Types.Mixed,
      default: {},
    },
    deduplicationKey: {
      type: String,
      required: true,
    },
    entityType: {
      type: String,
      trim: true,
      default: null,
    },
    entityId: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    entityName: {
      type: String,
      trim: true,
      default: null,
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
    acknowledgedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
    resolvedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
)

businessAnomalySchema.index(
  { businessId: 1, deduplicationKey: 1 },
  { unique: true }
)
businessAnomalySchema.index({ businessId: 1, status: 1, detectedAt: -1 })

export type BusinessAnomalyDocument = InferSchemaType<
  typeof businessAnomalySchema
>

const BusinessAnomaly = model('BusinessAnomaly', businessAnomalySchema)

export default BusinessAnomaly
