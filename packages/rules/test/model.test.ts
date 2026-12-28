import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { text } from 'node:stream/consumers'
import { afterEach, expect, it, vi } from 'vitest'
import { askModel } from '../src/model.ts'

const messages = [{ role: 'user' as const, content: 'hello' }]
const servers: ReturnType<typeof createServer>[] = []

async function modelThatSays(status: number, body: unknown) {
  const requests: { url?: string; authorization?: string; body: unknown }[] = []
  const server = createServer(async (req, res) => {
    const { authorization } = req.headers
    requests.push({ url: req.url, authorization, body: JSON.parse(await text(req)) })
    res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body))
  })
  servers.push(server)
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
  vi.stubEnv('AI_URL', `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`)
  vi.stubEnv('AI_MODEL', 'some-model')
  vi.stubEnv('AI_KEY', 'test-key')
  return requests
}

afterEach(() => {
  vi.unstubAllEnvs()
  for (const server of servers.splice(0)) server.close()
})

it('sends the messages with the key and gives back the answer', async () => {
  const requests = await modelThatSays(200, {
    choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: 'hi' } }],
  })
  expect(await askModel(messages)).toBe('hi')
  expect(requests).toEqual([
    {
      url: '/v1/chat/completions',
      authorization: 'Bearer test-key',
      body: { model: 'some-model', messages },
    },
  ])
})

it('fails on an answer that was cut off', async () => {
  await modelThatSays(200, {
    choices: [{ finish_reason: 'length', message: { content: '{"kind":"unch' } }],
  })
  await expect(askModel(messages)).rejects.toThrow('length')
})

it('passes on what the service says is wrong, without the key', async () => {
  await modelThatSays(401, { error: { message: 'bad credentials' } })
  const error = await askModel(messages).catch((err: Error) => err)
  expect(String(error)).toContain('401')
  expect(String(error)).toContain('bad credentials')
  expect(String(error)).not.toContain('test-key')
})

it('names the settings that are missing', async () => {
  await modelThatSays(200, {})
  vi.stubEnv('AI_KEY', '')
  await expect(askModel(messages)).rejects.toThrow('AI_KEY')
})
