import mongoose from 'mongoose'
import logger from './logger.js'

export async function connectMongo () {
  const uri = process.env.MONGO_URI
  if (!uri) throw new Error('MONGO_URI missing')
  mongoose.set('strictQuery', true)
  await mongoose.connect(uri, { autoIndex: true })
  logger.info('MongoDB connected')
}

