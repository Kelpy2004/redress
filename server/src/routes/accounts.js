import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { SignJWT } from 'jose'
import { readInput } from '../lib/read-input.js'
import { z } from 'zod'
import { HttpError } from '../lib/http-error.js'
import { hashPassword, matchesPassword } from '../lib/password.js'
import { Case } from '../models/case.js'
import { User } from '../models/user.js'
import { sampleCases } from '../sample-cases.js'

const sampleLifetimeMs = 24 * 60 * 60 * 1000
// Sample accounts need no sign-up, so this cap keeps a script from filling the database.
const samplesPerHour = 100

const credentials = z.object({
  email: z.string().trim().max(254).toLowerCase().pipe(z.email()),
  password: z.string().min(1).max(256),
})
const registration = credentials.extend({
  name: z.string().trim().min(1).max(100),
  password: z.string().min(8).max(256),
})

function publicUser(user) {
  const account = { id: user.id, name: user.name, email: user.email }
  return user.sample ? { ...account, sample: true, expiresAt: user.expiresAt } : account
}

export function accountsRouter({ key, secureCookies, session }) {
  const router = Router()
  const cookie = { httpOnly: true, sameSite: 'lax', secure: secureCookies, path: '/' }
  const lifetimeSeconds = 7 * 24 * 60 * 60

  async function startSession(res, user, status) {
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(user.id)
      .setIssuedAt()
      .setExpirationTime(`${lifetimeSeconds}s`)
      .sign(key)
    res.cookie('session', token, { ...cookie, maxAge: lifetimeSeconds * 1000 })
    res.status(status).json({ user: publicUser(user) })
  }

  router.post('/register', async (req, res) => {
    const { name, email, password } = readInput(
      registration,
      req.body,
      'Check your account details.',
    )
    const passwordHash = await hashPassword(password)
    let user
    try {
      user = await User.create({ name, email, passwordHash })
    } catch (err) {
      if (err.code === 11000) throw new HttpError(409, 'That email is already registered.')
      throw err
    }
    await startSession(res, user, 201)
  })

  router.post('/login', async (req, res) => {
    const { email, password } = readInput(credentials, req.body, 'Check your account details.')
    const user = await User.findOne({ email }).select('+passwordHash')
    if (!user || !(await matchesPassword(password, user.passwordHash))) {
      throw new HttpError(401, 'Incorrect email or password.')
    }
    await startSession(res, user, 200)
  })

  router.post('/sample', async (_req, res) => {
    const now = new Date()
    const recent = await User.countDocuments({
      sample: true,
      createdAt: { $gt: new Date(now - 60 * 60 * 1000) },
    })
    if (recent >= samplesPerHour) {
      throw new HttpError(
        429,
        'Too many sample accounts were opened in the last hour. Try again later.',
      )
    }
    const expiresAt = new Date(now.getTime() + sampleLifetimeMs)
    // Nobody is given the password, so the account can only be used through this session.
    const user = await User.create({
      name: 'Sample user',
      email: `sample-${randomUUID()}@sample.redress.invalid`,
      passwordHash: await hashPassword(randomUUID()),
      sample: true,
      expiresAt,
    })
    await Case.insertMany(sampleCases(now).map((c) => ({ ...c, userId: user._id, expiresAt })))
    await startSession(res, user, 201)
  })

  router.post('/logout', (_req, res) => {
    res.clearCookie('session', cookie).sendStatus(204)
  })

  router.get('/me', session, (req, res) => {
    res.json({ user: publicUser(req.user) })
  })
  return router
}
