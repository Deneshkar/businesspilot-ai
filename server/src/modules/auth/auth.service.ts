
import argon2 from 'argon2'
import User from '../../models/User'
import Business from '../../models/Business'
import Membership from '../../models/Membership'
import type { RegisterInput } from './auth.validation'
import {
  generateAccessToken,
  generateRefreshToken,
} from '../../utils/token'

export const registerUser = async (input: RegisterInput) => {
  const existingUser = await User.findOne({
    email: input.email,
  })

  if (existingUser) {
    throw new Error('An account with this email already exists')
  }

  const passwordHash = await argon2.hash(input.password, {
    type: argon2.argon2id,
  })

  const user = await User.create({
    name: input.name,
    email: input.email,
    passwordHash,
  })

  try {
    const business = await Business.create({
      name: input.businessName,
      businessType: 'electronics_retail',
      ownerId: user._id,
    })

    await Membership.create({
      userId: user._id,
      businessId: business._id,
      role: 'owner',
      status: 'active',
    })

    return {
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
      },
      business: {
        id: business._id,
        name: business.name,
        businessType: business.businessType,
      },
    }
  } catch (error) {
    // Avoid leaving an incomplete account if business setup fails.
    await Promise.all([
      Membership.deleteMany({ userId: user._id }),
      Business.deleteMany({ ownerId: user._id }),
      User.deleteOne({ _id: user._id }),
    ])

    throw error
  }
}

// LOGIN USER

export const loginUser = async (
  email: string,
  password: string
) => {
  const user = await User.findOne({ email }).select('+passwordHash')

  if (!user || !user.isActive) {
    throw new Error('Invalid email or password')
  }

  const passwordMatches = await argon2.verify(
    user.passwordHash,
    password
  )

  if (!passwordMatches) {
    throw new Error('Invalid email or password')
  }

  const accessToken = generateAccessToken(user._id.toString())
  const refreshToken = generateRefreshToken(user._id.toString())

  return {
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
    },
    accessToken,
    refreshToken,
  }
}
