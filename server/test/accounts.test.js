import { randomUUID } from 'node:crypto'
import { SignJWT } from 'jose'
import mongoose from 'mongoose'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { disconnectDb } from '../src/db.js'
import { connectTestDb } from './support/test-db.js'

const email = `accounts-${randomUUID()}@example.org`
const registration = { name: 'Mira', email, password: 'correct horse ticket' }
const jwtSecret = 'a test-only signing key for account routes'
const app = createApp({ jwtSecret })
const agent = request.agent(app)

beforeAll(connectTestDb)

afterAll(async () => {
  if (mongoose.connection.db) await mongoose.connection.db.collection('users').deleteOne({ email })
  await disconnectDb()
})

describe('accounts', () => {
  it('registers a user, restores their session, signs out and accepts a fresh login', async () => {
    const registered = await agent
      .post('/api/auth/register')
      .send({ ...registration, email: email.toUpperCase() })
    expect(registered.status).toBe(201)
    expect(registered.body.user).toEqual({ id: expect.any(String), name: 'Mira', email })
    const cookie = registered.headers['set-cookie'][0]
    expect(cookie).toContain('HttpOnly')
    expect(cookie).toContain('SameSite=Lax')
    const stored = await mongoose.connection.db.collection('users').findOne({ email })
    expect(stored.passwordHash).toBeTruthy()
    expect(stored.passwordHash).not.toContain(registration.password)
    expect((await agent.get('/api/auth/me')).body).toEqual(registered.body)
    const expired = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(registered.body.user.id)
      .setExpirationTime(1)
      .sign(new TextEncoder().encode(jwtSecret))
    const stale = await request(app).get('/api/auth/me').set('Cookie', `session=${expired}`)
    expect(stale.status).toBe(401)
    expect((await agent.post('/api/auth/logout')).status).toBe(204)
    expect((await agent.get('/api/auth/me')).status).toBe(401)
    const login = await agent
      .post('/api/auth/login')
      .send({ email, password: registration.password })
    expect(login.status).toBe(200)
    expect((await agent.get('/api/auth/me')).body).toEqual(registered.body)
  })

  it('rejects an email already registered under different capitalization', async () => {
    const address = `duplicate-${email}`
    try {
      const responses = await Promise.all(
        [address, address.toUpperCase()].map((value) =>
          request(app)
            .post('/api/auth/register')
            .send({ ...registration, email: value }),
        ),
      )
      expect(responses.map((r) => r.status).sort()).toEqual([201, 409])
    } finally {
      await mongoose.connection.db.collection('users').deleteOne({ email: address })
    }
  })

  it('returns the same login failure for a wrong password and an unknown user', async () => {
    const address = `login-${email}`
    try {
      await request(app)
        .post('/api/auth/register')
        .send({ ...registration, email: address })
        .expect(201)
      for (const value of [address, `absent-${email}`]) {
        const res = await request(app)
          .post('/api/auth/login')
          .send({ email: value, password: 'incorrect password' })
        expect(res.status).toBe(401)
        expect(res.body).toEqual({ error: { message: 'Incorrect email or password.' } })
      }
    } finally {
      await mongoose.connection.db.collection('users').deleteOne({ email: address })
    }
  })

  it('returns field errors for invalid registration input', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: ' ', email: 'bad', password: 'short' })
    expect(res.status).toBe(400)
    expect(Object.keys(res.body.error.details).sort()).toEqual(['email', 'name', 'password'])
  })

  it('explains invalid fields in plain words instead of Zod’s type notation', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: ' ', email: 'bad', password: 'short' })
    expect(res.body.error.details).toEqual({
      name: 'This field is required.',
      email: 'Enter a valid email address.',
      password: 'Use at least 8 characters.',
    })
  })

  it('says a missing field is required instead of naming its expected type', async () => {
    const res = await request(app).post('/api/auth/register').send({ email: 'mira@example.com' })
    expect(res.status).toBe(400)
    expect(res.body.error.details).toEqual({
      name: 'This field is required.',
      password: 'This field is required.',
    })
  })

  it('rejects a malformed session cookie', async () => {
    const res = await request(app).get('/api/auth/me').set('Cookie', 'session=invalid')
    expect(res.status).toBe(401)
  })
})
