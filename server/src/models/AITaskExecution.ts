import { Schema, model, type InferSchemaType } from 'mongoose'

const aiTaskExecutionSchema = new Schema(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    taskId: {
      type: Schema.Types.ObjectId,
      ref: 'AITask',
      required: true,
      index: true,
    },
    stepId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    toolName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    arguments: {
      type: Schema.Types.Mixed,
      default: {},
    },
    capability: {
      type: String,
      default: null,
    },
    kind: {
      type: String,
      enum: ['read', 'prepare_approval', 'analysis'],
      default: 'analysis',
    },
    risk: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'low',
    },
    status: {
      type: String,
      enum: [
        'success',
        'failed',
        'denied',
        'awaiting_approval',
        'skipped',
      ],
      required: true,
    },
    result: {
      type: Schema.Types.Mixed,
      default: null,
    },
    error: {
      type: String,
      default: null,
      maxlength: 1000,
    },
    durationMs: {
      type: Number,
      default: 0,
      min: 0,
    },
    approvalId: {
      type: Schema.Types.ObjectId,
      ref: 'Approval',
      default: null,
    },
  },
  { timestamps: true }
)

aiTaskExecutionSchema.index({ businessId: 1, taskId: 1, createdAt: 1 })
aiTaskExecutionSchema.index({ businessId: 1, createdAt: -1 })

export type AITaskExecutionDocument = InferSchemaType<
  typeof aiTaskExecutionSchema
>

const AITaskExecution = model('AITaskExecution', aiTaskExecutionSchema)

export default AITaskExecution
