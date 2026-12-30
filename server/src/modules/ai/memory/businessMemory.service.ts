import mongoose from 'mongoose'

import BusinessMemory from '../../../models/BusinessMemory'

export class BusinessMemoryError extends Error {
  readonly statusCode: number

  constructor(message: string, statusCode = 400) {
    super(message)
    this.name = 'BusinessMemoryError'
    this.statusCode = statusCode
  }
}

const readRetentionDays = (): number => {
  const raw = process.env.BUSINESS_MEMORY_RETENTION_DAYS
  const value = raw ? Number(raw) : Number.NaN

  if (!Number.isFinite(value) || value <= 0) {
    return 365
  }

  return Math.floor(value)
}

const computeExpiry = (retentionDays?: number): Date => {
  const days =
    retentionDays && retentionDays > 0
      ? retentionDays
      : readRetentionDays()

  return new Date(Date.now() + days * 24 * 60 * 60 * 1000)
}

const notExpiredFilter = () => ({
  $or: [
    { expiresAt: null },
    { expiresAt: { $gt: new Date() } },
  ],
})

export const listBusinessMemory = async (
  businessId: string,
  options: { includeUnconfirmed?: boolean } = {}
) => {
  const filter: Record<string, unknown> = {
    businessId,
    ...notExpiredFilter(),
  }

  if (!options.includeUnconfirmed) {
    filter.confirmed = true
  }

  return BusinessMemory.find(filter)
    .populate('createdBy', 'name email')
    .populate('updatedBy', 'name email')
    .sort({ updatedAt: -1 })
}

export const getConfirmedMemoryContext = async (
  businessId: string
): Promise<string[]> => {
  const memories = await BusinessMemory.find({
    businessId,
    confirmed: true,
    ...notExpiredFilter(),
  })
    .sort({ updatedAt: -1 })
    .limit(20)
    .lean()

  return memories.map(
    (memory) => `[${memory.category}] ${memory.key}: ${memory.value}`
  )
}

export const upsertBusinessMemory = async (
  businessId: string,
  userId: string,
  input: {
    key: string
    value: string
    category?: 'preference' | 'instruction' | 'workflow'
    confirmed?: boolean
    retentionDays?: number
  }
) => {
  if (
    !mongoose.isValidObjectId(businessId) ||
    !mongoose.isValidObjectId(userId)
  ) {
    throw new BusinessMemoryError('Invalid business or user identity', 400)
  }

  const memory = await BusinessMemory.findOneAndUpdate(
    { businessId, key: input.key },
    {
      $set: {
        value: input.value,
        category: input.category ?? 'preference',
        confirmed: input.confirmed ?? false,
        updatedBy: userId,
        expiresAt: computeExpiry(input.retentionDays),
      },
      $setOnInsert: {
        businessId,
        key: input.key,
        createdBy: userId,
      },
    },
    { new: true, upsert: true, runValidators: true }
  )

  return memory
}

export const confirmBusinessMemory = async (
  businessId: string,
  memoryId: string,
  userId: string
) => {
  if (!mongoose.isValidObjectId(memoryId)) {
    throw new BusinessMemoryError('Invalid memory ID', 400)
  }

  const memory = await BusinessMemory.findOneAndUpdate(
    { _id: memoryId, businessId },
    { $set: { confirmed: true, updatedBy: userId } },
    { new: true, runValidators: true }
  )

  if (!memory) {
    throw new BusinessMemoryError('Business memory entry not found', 404)
  }

  return memory
}

export const deleteBusinessMemory = async (
  businessId: string,
  memoryId: string
) => {
  if (!mongoose.isValidObjectId(memoryId)) {
    throw new BusinessMemoryError('Invalid memory ID', 400)
  }

  const result = await BusinessMemory.deleteOne({
    _id: memoryId,
    businessId,
  })

  if (result.deletedCount !== 1) {
    throw new BusinessMemoryError('Business memory entry not found', 404)
  }

  return { deleted: true }
}

export const purgeExpiredMemory = async (businessId?: string) => {
  const filter: Record<string, unknown> = {
    expiresAt: { $lte: new Date() },
  }

  if (businessId) {
    filter.businessId = businessId
  }

  const result = await BusinessMemory.deleteMany(filter)
  return { deletedCount: result.deletedCount ?? 0 }
}
