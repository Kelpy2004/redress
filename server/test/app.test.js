import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'

const app = createApp()

describe('GET /api/health', () => {
  it('reports that the API is up and the database is not connected yet', async () => {
    const res = await request(app).get('/api/health')

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ status: 'ok', database: 'disconnected' })
  })
})

describe('error responses', () => {
  it('answers an unknown API route with a JSON 404', async () => {
    const res = await request(app).get('/api/nope')

    expect(res.status).toBe(404)
    expect(res.body).toEqual({ error: { message: 'No route for GET /api/nope' } })
  })

  it("rejects a malformed JSON body with a plain message, not the parser's", async () => {
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"title": ')

    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: { message: 'The request body is not valid JSON.' } })
  })
})
