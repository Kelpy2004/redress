import express from 'express'
import helmet from 'helmet'
import { errorHandler, notFound } from './middleware/errors.js'
import { healthRouter } from './routes/health.js'

export function createApp() {
  const app = express()

  app.use(helmet())
  app.use(express.json({ limit: '100kb' }))

  app.use('/api/health', healthRouter)

  app.use(notFound)
  app.use(errorHandler)
  return app
}
