
import { Schema, model, type InferSchemaType } from 'mongoose'

const membershipSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    businessId: {
      type: Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
    },

    role: {
      type: String,
      enum: ['owner', 'admin', 'manager', 'staff'],
      default: 'staff',
      required: true,
    },

    status: {
      type: String,
      enum: ['active', 'invited', 'suspended'],
      default: 'active',
    },
  },
  {
    timestamps: true,
  }
)

// A user can have only one membership per business.
membershipSchema.index(
  { userId: 1, businessId: 1 },
  { unique: true }
)

// Helps retrieve business members efficiently.
membershipSchema.index({ businessId: 1, status: 1 })

export type MembershipDocument =
  InferSchemaType<typeof membershipSchema>

const Membership = model('Membership', membershipSchema)

export default Membership
