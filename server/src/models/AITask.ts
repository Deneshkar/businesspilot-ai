import {
  Schema,
  model,
  type HydratedDocument,
  type InferSchemaType,
} from 'mongoose'

const PLAN_STEP_STATUSES = [
  'pending',
  'running',
  'completed',
  'failed',
  'awaiting_approval',
  'skipped',
] as const

export type PlanStepStatus = (typeof PLAN_STEP_STATUSES)[number]

const taskPlanStepSchema = new Schema(
  {
    stepId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    toolName: {
      type: String,
      default: null,
      trim: true,
      maxlength: 80,
    },
    arguments: {
      type: Schema.Types.Mixed,
      default: {},
    },
    forEach: {
      type: Schema.Types.Mixed,
      default: null,
    },
    dependsOn: {
      type: [String],
      default: [],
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
    policy: {
      type: String,
      default: null,
    },
    status: {
      type: String,
      enum: PLAN_STEP_STATUSES,
      default: 'pending',
    },
    result: {
      type: Schema.Types.Mixed,
      default: null,
    },
    error: {
      type: String,
      default: null,
    },
    approvalId: {
      type: Schema.Types.ObjectId,
      ref: 'Approval',
      default: null,
    },
    startedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    durationMs: {
      type: Number,
      default: null,
      min: 0,
    },
  },
  { _id: false }
)

const aiTaskSchema = new Schema(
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
    request: {
      type: String,
      required: true,
      trim: true,
      maxlength: 4000,
    },
    goal: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    status: {
      type: String,
      enum: [
        'pending',
        'planning',
        'awaiting_approval',
        'executing',
        'completed',
        'failed',
        'rejected',
        'cancelled',
      ],
      default: 'pending',
      required: true,
    },
    plan: {
      type: [taskPlanStepSchema],
      default: [],
    },
    summary: {
      type: String,
      default: null,
      maxlength: 4000,
    },
    response: {
      type: Schema.Types.Mixed,
      default: null,
    },
    approvalIds: {
      type: [Schema.Types.ObjectId],
      ref: 'Approval',
      default: [],
    },
    error: {
      type: String,
      default: null,
      maxlength: 1000,
    },
    cancelRequested: {
      type: Boolean,
      default: false,
    },
    limits: {
      type: Schema.Types.Mixed,
      default: {},
    },
    startedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
)

aiTaskSchema.index({ businessId: 1, createdAt: -1 })
aiTaskSchema.index({ businessId: 1, status: 1 })

type AITaskFields = InferSchemaType<typeof aiTaskSchema>

export type AITaskDocument = HydratedDocument<AITaskFields>

const AITask = model('AITask', aiTaskSchema)

export default AITask
