import path from 'node:path'
import cookieParser from 'cookie-parser'
import express from 'express'
import helmet from 'helmet'
import { errorHandler, notFound } from './middleware/errors.js'
import { healthRouter } from './routes/health.js'
import { accountsRouter } from './routes/accounts.js'

export function createApp({ clientDist, jwtSecret, secureCookies = false } = {}) {
  const app = express()

  app.use(helmet())
  app.use(express.json({ limit: '100kb' }))

  app.use('/api/health', healthRouter)
  app.use('/api/auth', cookieParser(), accountsRouter({ jwtSecret, secureCookies }))
  app.use('/api', notFound)

  // In production the API also serves the built React app, so there is one origin and no CORS.
  if (clientDist) {
    app.use(express.static(clientDist))
    app.get('/{*path}', (_req, res) => res.sendFile(path.join(clientDist, 'index.html')))
  }

  app.use(notFound)
  app.use(errorHandler)
  return app
}
