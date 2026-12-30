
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
import agentRoutes from './modules/ai/agent/agent.routes'
import approvalRoutes from './modules/approvals/approvals.routes'
import employeeRoutes from './modules/employees/employees.routes'
import automationRoutes from './modules/automation/automation.routes'
import intelligenceRoutes from './modules/business-intelligence/intelligence.routes'

const app = express()

// Security headers
app.use(helmet())

// Frontend communication
app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
  })
)

// Parse JSON requests and retain the raw body for webhook signature checks
app.use(
  express.json({
    verify: (req, _res, buf) => {
      ;(req as unknown as { rawBody?: Buffer }).rawBody = buf
    },
  })
)

// HTTP request logging
app.use(morgan('dev'))

// Authentication routes
app.use('/api/v1/auth', authRoutes)

// Root endpoint
app.get('/', (_req, res) => {
  res.json({
    success: true,
    message: 'Welcome to Shalora AI API',
  })
})

// Health check endpoint
app.get('/api/v1/health', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'Shalora AI backend is running',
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
        permissions: req.businessPermissions ?? [],
      },
    })
  }
)
app.use('/api/v1/inventory', inventoryRoutes)
app.use('/api/v1/customers', customerRoutes)
app.use('/api/v1/orders', orderRoutes)
app.use('/api/v1/reports', reportsRoutes)
app.use('/api/v1/ai', aiRoutes)
app.use('/api/v1/ai', agentRoutes)
app.use('/api/v1/approvals', approvalRoutes)
app.use('/api/v1/employees', employeeRoutes)
app.use('/api/v1/automation', automationRoutes)
app.use('/api/v1/intelligence', intelligenceRoutes)

export default app
