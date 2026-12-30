
import 'dotenv/config'

import app from './app'
import { connectDatabase } from './config/database'
import { startMonitoringScheduler } from './modules/ai/monitoring/monitoring.scheduler'
import { startForecastScheduler } from './modules/business-intelligence/forecasting/forecast.scheduler'

const PORT = Number(process.env.PORT) || 5000

const startServer = async (): Promise<void> => {
  try {
    // Connect to MongoDB before accepting API requests
    await connectDatabase()
    startMonitoringScheduler()
    await startForecastScheduler()

    app.listen(PORT, () => {
      console.log('====================================')
      console.log('Shalora AI Backend')
      console.log('====================================')
      console.log(`Server running on port ${PORT}`)
      console.log(`Environment: ${process.env.NODE_ENV}`)
      console.log(`Health: http://localhost:${PORT}/api/v1/health`)
      console.log('====================================')
    })
  } catch (error) {
    console.error('Unable to start backend:', error)
    process.exit(1)
  }
}

void startServer()
