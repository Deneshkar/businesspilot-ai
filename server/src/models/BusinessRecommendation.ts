import { Schema, model, type InferSchemaType } from 'mongoose'

export const RECOMMENDATION_TYPES = [
  'inventory',
  'sales',
  'customer',
  'risk',
  'operations',
] as const

export type RecommendationType = (typeof RECOMMENDATION_TYPES)[number]

export const RECOMMENDATION_PRIORITIES = [
  'low',
  'medium',
  'high',
  'critical',
] as const

export type RecommendationPriority =
  (typeof RECOMMENDATION_PRIORITIES)[number]

export const RECOMMENDATION_STATUSES = [
  'open',
  'accepted',
  'rejected',
  'dismissed',
] as const

export type RecommendationStatus =
  (typeof RECOMMENDATION_STATUSES)[number]

const evidenceSchema = new Schema(
  {
    label: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    value: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    detail: {
      type: String,
      trim: true,
      maxlength: 500,
    },
  },
  { _id: false }
)

const businessRecommendationSchema = new Schema(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: RECOMMENDATION_TYPES,
      required: true,
    },
    category: {
      type: String,
      trim: true,
      maxlength: 80,
      default: null,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    reasoning: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: null,
    },
    suggestedAction: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    priority: {
      type: String,
      enum: RECOMMENDATION_PRIORITIES,
      default: 'medium',
    },
    confidence: {
      type: Number,
      min: 0,
      max: 1,
      default: 0.5,
    },
    confidenceLabel: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'medium',
    },
    limitations: {
      type: [String],
      default: [],
    },
    evidence: {
      type: [evidenceSchema],
      default: [],
    },
    relatedProductId: {
      type: Schema.Types.ObjectId,
      ref: 'Product',
      default: null,
    },
    relatedCustomerId: {
      type: Schema.Types.ObjectId,
      ref: 'Customer',
      default: null,
    },
    deduplicationKey: {
      type: String,
      required: true,
    },
    periodStart: {
      type: Date,
      default: null,
    },
    periodEnd: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: RECOMMENDATION_STATUSES,
      default: 'open',
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    reviewNote: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    source: {
      type: String,
      trim: true,
      default: 'rule_engine',
    },
    generatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
)

businessRecommendationSchema.index(
  { businessId: 1, deduplicationKey: 1 },
  { unique: true }
)
businessRecommendationSchema.index({ businessId: 1, status: 1, priority: 1 })
businessRecommendationSchema.index({ businessId: 1, generatedAt: -1 })

export type BusinessRecommendationDocument = InferSchemaType<
  typeof businessRecommendationSchema
>

const BusinessRecommendation = model(
  'BusinessRecommendation',
  businessRecommendationSchema
)

export default BusinessRecommendation
