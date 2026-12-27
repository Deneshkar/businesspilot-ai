
import mongoose from 'mongoose'

export const connectDatabase = async (): Promise<void> => {
  try {
    const mongoUri = process.env.MONGODB_URI

    if (!mongoUri) {
      throw new Error('MONGODB_URI is missing from the environment variables')
    }

    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 10000,
    })

    console.log('====================================')
    console.log('MongoDB Connected Successfully')
    console.log(`Database: ${mongoose.connection.name}`)
    console.log('====================================')
  } catch (error) {
    console.error('MongoDB connection failed:', error)
    throw error
  }
}
