import { Router } from 'express'
import { isDbConnected } from '../db.js'

export const healthRouter = Router()

healthRouter.get('/', (_req, res) => {
  res.json({ status: 'ok', database: isDbConnected() ? 'connected' : 'disconnected' })
})
