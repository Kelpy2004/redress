import path from 'node:path'
import cookieParser from 'cookie-parser'
import express from 'express'
import helmet from 'helmet'
import { errorHandler, notFound } from './middleware/errors.js'
import { healthRouter } from './routes/health.js'
import { accountsRouter } from './routes/accounts.js'
import { casesRouter } from './routes/cases.js'
import { dashboardRouter } from './routes/dashboard.js'
import { requireSession } from './middleware/session.js'

export function createApp({ clientDist, jwtSecret, secureCookies = false } = {}) {
  const app = express()
  const key = new TextEncoder().encode(jwtSecret)
  const session = requireSession(key)

  app.use(helmet())
  app.use(express.json({ limit: '100kb' }))

  app.use('/api/health', healthRouter)
  app.use('/api', cookieParser())
  app.use('/api/auth', accountsRouter({ key, secureCookies, session }))
  app.use('/api/cases', session, casesRouter)
  app.use('/api/dashboard', session, dashboardRouter)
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
