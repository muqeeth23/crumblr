import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import compression from 'compression'
import rateLimit from 'express-rate-limit'
import hpp from 'hpp'
import xss from 'xss-clean'
import morgan from 'morgan'
import pinoHttp from 'pino-http'
import createError from 'http-errors'

import authRouter from '../routes/auth.js'
import postRouter from '../routes/posts.js'
import s3Router from '../routes/s3.js'
import logger from './logger.js'

const app = express()

app.set('trust proxy', 1)
app.use(pinoHttp({ logger }))
app.use(morgan('combined'))
app.use(helmet())
app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') || '*', credentials: true }))
app.use(compression())
app.use(hpp())
app.use(xss())
app.use(express.json({ limit: '1mb' }))

// Health
app.get('/healthz', (req, res) => res.json({ ok: true }))

// API routes
app.use('/api/auth', authRouter)
app.use('/api/posts', postRouter)
app.use('/api/s3', s3Router)

// 404
app.use((req, res, next) => next(createError(404, 'Not found')))

// Error handler
app.use((err, req, res, next) => {
  const status = err.status || 500
  const message = err.message || 'Server error'
  if (status >= 500) req.log.error({ err }, 'Internal error')
  res.status(status).json({ error: message })
})

export default app

