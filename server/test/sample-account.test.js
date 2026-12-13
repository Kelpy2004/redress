import mongoose from 'mongoose'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { disconnectDb } from '../src/db.js'
import { Case } from '../src/models/case.js'
import { User } from '../src/models/user.js'
import { connectTestDb } from './support/test-db.js'

const app = createApp({ jwtSecret: 'a test-only signing key for sample accounts' })
const day = 24 * 60 * 60 * 1000

async function removeSampleAccounts() {
  const users = await User.find({ sample: true }, '_id')
  await Case.deleteMany({ userId: { $in: users.map((u) => u._id) } })
  await User.deleteMany({ sample: true })
}

beforeAll(async () => {
  await connectTestDb()
  await removeSampleAccounts()
})

afterAll(async () => {
  if (mongoose.connection.db) await removeSampleAccounts()
  await disconnectDb()
})

describe('sample accounts', () => {
  it('opens a signed-in account that already holds the six sample cases', async () => {
    const agent = request.agent(app)
    const opened = await agent.post('/api/auth/sample')
    expect(opened.status).toBe(201)
    expect(opened.body.user).toMatchObject({ name: 'Sample user', sample: true })

    const listed = await agent.get('/api/cases')
    expect(listed.status).toBe(200)
    expect(listed.body.cases.map((c) => c.title).sort()).toEqual([
      'Broadband billed after cancellation',
      'Cancelled flight refunded as a credit shell',
      'Card charged after cancelling a subscription',
      'Hospital claim cut by ₹18,400',
      'Return picked up, refund never arrived',
      'UPI payment debited twice',
    ])
  })

  it('has MongoDB delete a sample account and its cases a day after it opens', async () => {
    const before = Date.now()
    const opened = await request(app).post('/api/auth/sample')
    const user = await User.findById(opened.body.user.id)
    const cases = await Case.find({ userId: user._id })

    expect(user.expiresAt - before).toBeGreaterThanOrEqual(day)
    expect(user.expiresAt - before).toBeLessThan(day + 60_000)
    expect(cases.every((c) => c.expiresAt.getTime() === user.expiresAt.getTime())).toBe(true)
    for (const model of [User, Case]) {
      await model.init()
      const indexes = await model.collection.indexes()
      expect(indexes.find((i) => i.key.expiresAt)).toMatchObject({ expireAfterSeconds: 0 })
    }
  })

  it('deletes a case the visitor adds to a sample account along with the account', async () => {
    const agent = request.agent(app)
    const opened = await agent.post('/api/auth/sample')
    const added = await agent.post('/api/cases').send({
      title: 'ATM kept the cash',
      company: 'Kestrel Bank',
      sector: 'banking',
      description: 'The ATM showed an error and debited the amount anyway.',
      desiredOutcome: 'refund',
    })
    expect(added.status).toBe(201)

    const user = await User.findById(opened.body.user.id)
    const stored = await Case.findById(added.body.case._id)
    expect(stored.expiresAt.getTime()).toBe(user.expiresAt.getTime())
  })

  it('stops opening sample accounts once 100 have opened in the last hour', async () => {
    const recent = Array.from({ length: 100 }, (_, i) => ({
      name: 'Sample user',
      email: `burst-${i}@sample.redress.invalid`,
      passwordHash: 'unused',
      sample: true,
    }))
    await User.collection.insertMany(recent.map((u) => ({ ...u, createdAt: new Date() })))

    const res = await request(app).post('/api/auth/sample')
    expect(res.status).toBe(429)
    expect(res.body).toEqual({
      error: { message: 'Too many sample accounts were opened in the last hour. Try again later.' },
    })
  })
})
