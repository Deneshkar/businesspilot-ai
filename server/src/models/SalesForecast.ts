import { Schema, model, type InferSchemaType } from 'mongoose'

export const FORECAST_MODELS = [
  'moving_average',
  'exponential_smoothing',
  'seasonal_naive',
] as const

export type ForecastModelName = (typeof FORECAST_MODELS)[number]

const forecastPointSchema = new Schema(
  {
    periodStart: {
      type: Date,
      required: true,
    },
    label: {
      type: String,
      required: true,
      trim: true,
    },
    predicted: {
      type: Number,
      required: true,
      min: 0,
    },
    lowerBound: {
      type: Number,
      required: true,
      min: 0,
    },
    upperBound: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
)

const salesForecastSchema = new Schema(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    scope: {
      type: String,
      enum: ['product_demand', 'monthly_sales'],
      required: true,
    },
    productId: {
      type: Schema.Types.ObjectId,
      ref: 'Product',
      default: null,
    },
    productName: {
      type: String,
      trim: true,
      default: null,
    },
    sku: {
      type: String,
      trim: true,
      default: null,
    },
    metric: {
      type: String,
      enum: ['units', 'revenue'],
      required: true,
    },
    granularity: {
      type: String,
      enum: ['day', 'month'],
      required: true,
    },
    model: {
      type: String,
      enum: FORECAST_MODELS,
      required: true,
    },
    horizon: {
      type: Number,
      required: true,
      min: 1,
    },
    predictions: {
      type: [forecastPointSchema],
      default: [],
    },
    metrics: {
      mae: { type: Number, default: null },
      rmse: { type: Number, default: null },
      mape: { type: Number, default: null },
      wape: { type: Number, default: null },
      sampleSize: { type: Number, default: 0 },
    },
    accuracyEvaluation: {
      evaluatedAt: { type: Date, default: null },
      evaluatedPoints: { type: Number, min: 0, default: 0 },
      actuals: {
        type: [{
          periodStart: { type: Date, required: true },
          predicted: { type: Number, required: true },
          actual: { type: Number, required: true },
          error: { type: Number, required: true },
        }],
        default: [],
      },
      metrics: {
        mae: { type: Number, default: null },
        rmse: { type: Number, default: null },
        mape: { type: Number, default: null },
        wape: { type: Number, default: null },
        sampleSize: { type: Number, default: 0 },
      },
    },
    datasetStart: {
      type: Date,
      default: null,
    },
    datasetEnd: {
      type: Date,
      default: null,
    },
    summary: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: null,
    },
    limitations: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ['completed', 'insufficient_data'],
      default: 'completed',
    },
    generatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    generatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
)

salesForecastSchema.index({ businessId: 1, generatedAt: -1 })
salesForecastSchema.index({
  businessId: 1,
  scope: 1,
  productId: 1,
  generatedAt: -1,
})

export type SalesForecastDocument = InferSchemaType<
  typeof salesForecastSchema
>

const SalesForecast = model('SalesForecast', salesForecastSchema)

export default SalesForecast
