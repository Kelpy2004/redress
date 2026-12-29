import files from '@fastify/static'
import { card, idOf } from '@redress/casefile/device'
import { signerOf } from '@redress/casefile/request'
import { Refused, signed } from '@redress/casefile/signed'
import Fastify, { type FastifyError, type FastifyInstance, type FastifyRequest } from 'fastify'
import { join } from 'node:path'
import { z } from 'zod'
import { addCard, cardOf } from './cards.ts'
import type { AsDevice } from './database.ts'
import { addChanges, addEntry, casesOf, pull } from './logs.ts'

class HttpError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const caseId = z.string().regex(/^[0-9a-f]{64}$/)
const deviceId = z.string().regex(/^[0-9a-f]{32}$/)
const count = z.coerce.number().int().min(0)
const params = z.object({ id: caseId })
const cursor = z.object({ entries: count, changes: count })
const maxChange = 1_000_000
const changesBody = z.array(signed.extend({ text: z.string().max(maxChange) }))

function statusOf(err: Error & Partial<FastifyError>) {
  if (err instanceof HttpError) return err.status
  if (err instanceof Refused) return 422
  if (err instanceof z.ZodError || err instanceof SyntaxError) return 400
  return err.statusCode ?? 500
}

const pageHeaders = {
  'content-security-policy': "frame-ancestors 'none'",
  'cross-origin-opener-policy': 'same-origin',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
}

// `site` is the folder of the built web app. From the same address, it needs no cross-origin access.
export function buildApp(inTransaction: AsDevice, origin: string, site?: string) {
  const app = Fastify({
    bodyLimit: 2 * maxChange,
    // no addresses of people, only ids that mean nothing outside this database
    logger: { serializers: { req: ({ method, url }) => ({ method, url }) } },
  })
  app.addHook('onSend', async (_req, reply) => void reply.headers(pageHeaders))
  app.setErrorHandler((err: Error, req, reply) => {
    const status = statusOf(err)
    if (status === 500) req.log.error(err)
    const message = status === 500 ? 'Something went wrong on the server.' : err.message
    return reply.status(status).send({ error: { message } })
  })

  app.register(async (api) => addRoutes(api, inTransaction, origin), { prefix: '/api' })
  if (site) {
    app.register(files, {
      root: site,
      redirect: true,
      cacheControl: false,
      preCompressed: true,
      setHeaders: (reply, path) => {
        const named = path.includes(join('_next', 'static'))
        reply.header('cache-control', named ? 'public, max-age=31536000, immutable' : 'no-cache')
      },
    })
  }
  app.setNotFoundHandler((req, reply) => {
    if (!site || req.url.startsWith('/api/')) throw new HttpError(404, 'Not found.')
    return reply.status(404).sendFile('404.html')
  })
  return app
}

function addRoutes(api: FastifyInstance, inTransaction: AsDevice, origin: string) {
  // the signature covers the exact bytes, so the routes parse the body themselves
  api.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) =>
    done(null, body),
  )
  api.addHook('onSend', async (_req, reply) => void reply.header('cache-control', 'no-store'))

  async function deviceOf({ headers, method, url, body }: FastifyRequest) {
    const expected = {
      origin,
      method,
      path: url,
      at: Date.now(),
      body: (body as string | undefined) ?? '',
    }
    try {
      return await signerOf(headers.authorization ?? '', expected)
    } catch (err) {
      throw err instanceof Refused ? new HttpError(401, err.message) : err
    }
  }

  api.put('/card', async (req) => {
    const device = await deviceOf(req)
    const keys = card.parse(JSON.parse(req.body as string))
    if ((await idOf(keys)) !== device) throw new Refused('These keys belong to another device.')
    await inTransaction(device, 'write', (query) => addCard(query, device, keys))
    return {}
  })

  api.get('/cards/:id', async (req) => {
    const device = await deviceOf(req)
    const { id } = z.object({ id: deviceId }).parse(req.params)
    return { card: await inTransaction(device, 'read', (query) => cardOf(query, id)) }
  })

  api.get('/cases', async (req) => {
    const device = await deviceOf(req)
    return inTransaction(device, 'read', (query) => casesOf(query, device))
  })

  api.get('/cases/:id', async (req) => {
    const device = await deviceOf(req)
    const { id } = params.parse(req.params)
    const after = cursor.parse(req.query)
    return inTransaction(device, 'read', (query) => pull(query, id, after))
  })

  api.post('/cases/:id/entries', async (req, reply) => {
    const device = await deviceOf(req)
    const { id } = params.parse(req.params)
    const entry = signed.parse(JSON.parse(req.body as string))
    const added = await inTransaction(device, 'write', (query) =>
      addEntry(query, device, id, entry),
    )
    return reply.status(added ? 200 : 409).send({})
  })

  api.post('/cases/:id/changes', async (req, reply) => {
    const device = await deviceOf(req)
    const { id } = params.parse(req.params)
    const changes = changesBody.parse(JSON.parse(req.body as string))
    const added = await inTransaction(device, 'write', (query) =>
      addChanges(query, device, id, changes),
    )
    return reply.status(added ? 200 : 409).send({})
  })
}
