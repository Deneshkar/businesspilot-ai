import { Schema, model, type InferSchemaType } from 'mongoose'
import { PERMISSIONS, ROLES } from '../config/permissions'

const permissionValues = Object.values(PERMISSIONS)

const permissionOverridesSchema = new Schema(
  {
    granted: {
      type: [String],
      enum: permissionValues,
      default: [],
    },

    revoked: {
      type: [String],
      enum: permissionValues,
      default: [],
    },
  },
  {
    _id: false,
  }
)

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
      enum: ROLES,
      required: true,
    },

    status: {
      type: String,
      enum: ['active', 'invited', 'suspended'],
      default: 'active',
    },

    permissionOverrides: {
      type: permissionOverridesSchema,
      default: () => ({ granted: [], revoked: [] }),
      validate: {
        validator: (
          value?: {
            granted?: string[]
            revoked?: string[]
          } | null
        ) => {
          const granted = value?.granted ?? []
          const revoked = value?.revoked ?? []

          return !granted.some((permission) =>
            revoked.includes(permission)
          )
        },
        message: 'A permission cannot be both granted and revoked',
      },
    },
  },
  {
    timestamps: true,
  }
)

// The Owner always retains full access and cannot have custom overrides.
membershipSchema.pre('validate', function () {
  if (this.role !== 'owner') {
    return
  }

  const granted = this.permissionOverrides?.granted ?? []
  const revoked = this.permissionOverrides?.revoked ?? []

  if (granted.length > 0 || revoked.length > 0) {
    this.invalidate(
      'permissionOverrides',
      'Owner memberships cannot have custom permission overrides'
    )
  }
})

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
