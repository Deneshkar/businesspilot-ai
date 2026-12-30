import { Schema, model, type InferSchemaType } from 'mongoose'

const forecastJobExecutionSchema = new Schema(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
    },
    queueJobId: {
      type: String,
      required: true,
    },
    type: {
      type: String,
      enum: ['product_demand', 'monthly_revenue', 'accuracy_evaluation'],
      required: true,
    },
    status: {
      type: String,
      enum: ['running', 'completed', 'failed'],
      required: true,
      default: 'running',
    },
    attempts: {
      type: Number,
      min: 0,
      default: 0,
    },
    startedAt: {
      type: Date,
      required: true,
    },
    finishedAt: {
      type: Date,
      default: null,
    },
    durationMs: {
      type: Number,
      min: 0,
      default: null,
    },
    resultSummary: {
      type: Schema.Types.Mixed,
      default: null,
    },
    lastError: {
      type: String,
      maxlength: 1000,
      default: null,
    },
  },
  { timestamps: true }
)

forecastJobExecutionSchema.index(
  { businessId: 1, queueJobId: 1 },
  { unique: true }
)
forecastJobExecutionSchema.index({ businessId: 1, type: 1, startedAt: -1 })

export type ForecastJobExecutionDocument = InferSchemaType<
  typeof forecastJobExecutionSchema
>

const ForecastJobExecution = model(
  'ForecastJobExecution',
  forecastJobExecutionSchema
)

export default ForecastJobExecution
