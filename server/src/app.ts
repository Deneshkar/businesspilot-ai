
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import morgan from 'morgan'
import authRoutes from './modules/auth/auth.routes'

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

export default app
