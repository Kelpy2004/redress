import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'

describe('production mode: serving the built client', () => {
  let clientDist
  let app

  beforeAll(async () => {
    clientDist = await mkdtemp(path.join(tmpdir(), 'redress-dist-'))
    await writeFile(path.join(clientDist, 'index.html'), '<!doctype html><title>Redress</title>')
    app = createApp({ clientDist })
  })

  afterAll(() => rm(clientDist, { recursive: true, force: true }))

  it('serves index.html for client-side routes so a page refresh works', async () => {
    const res = await request(app).get('/cases/123')

    expect(res.status).toBe(200)
    expect(res.text).toContain('<title>Redress</title>')
  })

  it('still answers unknown API routes with JSON, not the HTML page', async () => {
    const res = await request(app).get('/api/nope')

    expect(res.status).toBe(404)
    expect(res.body).toEqual({ error: { message: 'No route for GET /api/nope' } })
  })
})
