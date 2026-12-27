
import type { Request, Response } from 'express'
import { ZodError } from 'zod'
import { registerSchema, loginSchema } from './auth.validation'
import { registerUser, loginUser } from './auth.service'

export const register = async (req: Request, res: Response) => {
  try {
    const input = registerSchema.parse(req.body)
    const result = await registerUser(input)

    return res.status(201).json({
      success: true,
      message: 'Account registered successfully',
      data: result,
    })
  } catch (error) {
    if (error instanceof ZodError) {
      return res.status(400).json({
        success: false,
        message: 'Invalid registration information',
        errors: error.issues,
      })
    }

    if (
      error instanceof Error &&
      error.message === 'An account with this email already exists'
    ) {
      return res.status(409).json({
        success: false,
        message: error.message,
      })
    }

    console.error('Registration error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to register account',
    })
  }
}

// LOGIN CONTROLLER

export const login = async (req: Request, res: Response) => {
  try {
    const input = loginSchema.parse(req.body)

    const result = await loginUser(
      input.email,
      input.password
    )

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      data: result,
    })
  } catch (error) {
    if (error instanceof ZodError) {
      return res.status(400).json({
        success: false,
        message: 'Invalid login information',
        errors: error.issues,
      })
    }

    if (
      error instanceof Error &&
      error.message === 'Invalid email or password'
    ) {
      return res.status(401).json({
        success: false,
        message: error.message,
      })
    }

    console.error('Login error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to login',
    })
  }
}
