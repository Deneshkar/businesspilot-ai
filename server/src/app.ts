
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import morgan from 'morgan'
import authRoutes from './modules/auth/auth.routes'

import { authenticate } from './middleware/auth.middleware'
import {
  requireBusinessAccess,
  type BusinessRequest,
} from './middleware/business.middleware'
import inventoryRoutes from './modules/inventory/inventory.routes'
import customerRoutes from './modules/customers/customers.routes'
import orderRoutes from './modules/orders/orders.routes'
import reportsRoutes from './modules/reports/reports.routes'
import aiRoutes from './modules/ai/ai.routes'
import approvalRoutes from './modules/approvals/approvals.routes'

const app = express()

// Security headers
app.use(helmet())

// Frontend communication
app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
  })
)

// Parse JSON requests
app.use(express.json())

// HTTP request logging
app.use(morgan('dev'))

// Authentication routes
app.use('/api/v1/auth', authRoutes)

// Root endpoint
app.get('/', (_req, res) => {
  res.json({
    success: true,
    message: 'Welcome to BusinessPilot AI API',
  })
})

// Health check endpoint
app.get('/api/v1/health', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'BusinessPilot AI backend is running',
    environment: process.env.NODE_ENV || 'development',
    timestamp: new Date().toISOString(),
  })
})

// Business access verification endpoint
app.get(
  '/api/v1/business/me',
  authenticate,
  requireBusinessAccess,
  (req: BusinessRequest, res) => {
    res.status(200).json({
      success: true,
      message: 'Business access verified',
      data: {
        userId: req.userId,
        businessId: req.businessId,
        role: req.businessRole,
      },
    })
  }
)
app.use('/api/v1/inventory', inventoryRoutes)
app.use('/api/v1/customers', customerRoutes)
app.use('/api/v1/orders', orderRoutes)
app.use('/api/v1/reports', reportsRoutes)
app.use('/api/v1/ai', aiRoutes)
app.use('/api/v1/approvals', approvalRoutes)

export default app
