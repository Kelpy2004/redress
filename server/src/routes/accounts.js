import { Router } from 'express'
import { errors, jwtVerify, SignJWT } from 'jose'
import { z } from 'zod'
import { HttpError } from '../lib/http-error.js'
import { hashPassword, matchesPassword } from '../lib/password.js'
import { User } from '../models/user.js'

const credentials = z.object({
  email: z.string().trim().max(254).toLowerCase().pipe(z.email()),
  password: z.string().min(1).max(256),
})
const registration = credentials.extend({
  name: z.string().trim().min(1).max(100),
  password: z.string().min(8).max(256),
})

function readBody(schema, body) {
  const result = schema.safeParse(body)
  if (result.success) return result.data
  const fields = z.flattenError(result.error).fieldErrors
  throw new HttpError(
    400,
    'Check your account details.',
    Object.fromEntries(Object.entries(fields).map(([field, messages]) => [field, messages[0]])),
  )
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email }
}

export function accountsRouter({ jwtSecret, secureCookies }) {
  const router = Router()
  const key = new TextEncoder().encode(jwtSecret)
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
    const { name, email, password } = readBody(registration, req.body)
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
    const { email, password } = readBody(credentials, req.body)
    const user = await User.findOne({ email }).select('+passwordHash')
    if (!user || !(await matchesPassword(password, user.passwordHash))) {
      throw new HttpError(401, 'Incorrect email or password.')
    }
    await startSession(res, user, 200)
  })

  router.post('/logout', (_req, res) => {
    res.clearCookie('session', cookie).sendStatus(204)
  })

  router.get('/me', async (req, res) => {
    const token = req.cookies.session
    if (typeof token !== 'string') throw new HttpError(401, 'Please sign in.')
    let subject
    try {
      const { payload } = await jwtVerify(token, key, {
        algorithms: ['HS256'],
        requiredClaims: ['sub', 'exp'],
      })
      subject = payload.sub
    } catch (err) {
      if (err instanceof errors.JOSEError) throw new HttpError(401, 'Please sign in.')
      throw err
    }
    const user = await User.findById(subject)
    if (!user) throw new HttpError(401, 'Please sign in.')
    res.json({ user: publicUser(user) })
  })
  return router
}
