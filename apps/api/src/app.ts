import { signerOf } from '@redress/casefile/request'
import { Refused, signed } from '@redress/casefile/signed'
import Fastify, { type FastifyError, type FastifyRequest } from 'fastify'
import { z } from 'zod'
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

export function buildApp(inTransaction: AsDevice, origin: string) {
  const app = Fastify({
    bodyLimit: 2 * maxChange,
    // no addresses of people, only ids that mean nothing outside this database
    logger: { serializers: { req: ({ method, url }) => ({ method, url }) } },
  })

  // the signature covers the exact bytes, so the routes parse the body themselves
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) =>
    done(null, body),
  )
  app.addHook('onSend', async (_req, reply) => void reply.header('cache-control', 'no-store'))

  app.setErrorHandler((err: Error, req, reply) => {
    const status = statusOf(err)
    if (status === 500) req.log.error(err)
    const message = status === 500 ? 'Something went wrong on the server.' : err.message
    return reply.status(status).send({ error: { message } })
  })
  app.setNotFoundHandler(() => {
    throw new HttpError(404, 'Not found.')
  })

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

  app.get('/cases', async (req) => {
    const device = await deviceOf(req)
    return inTransaction(device, 'read', (query) => casesOf(query, device))
  })

  app.get('/cases/:id', async (req) => {
    const device = await deviceOf(req)
    const { id } = params.parse(req.params)
    const after = cursor.parse(req.query)
    return inTransaction(device, 'read', (query) => pull(query, id, after))
  })

  app.post('/cases/:id/entries', async (req, reply) => {
    const device = await deviceOf(req)
    const { id } = params.parse(req.params)
    const entry = signed.parse(JSON.parse(req.body as string))
    const added = await inTransaction(device, 'write', (query) =>
      addEntry(query, device, id, entry),
    )
    return reply.status(added ? 200 : 409).send({})
  })

  app.post('/cases/:id/changes', async (req, reply) => {
    const device = await deviceOf(req)
    const { id } = params.parse(req.params)
    const changes = changesBody.parse(JSON.parse(req.body as string))
    const added = await inTransaction(device, 'write', (query) =>
      addChanges(query, device, id, changes),
    )
    return reply.status(added ? 200 : 409).send({})
  })

  return app
}
