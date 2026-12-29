import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { brotliCompressSync } from 'node:zlib'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { startApi } from './start.ts'

let folder: string
let api: Awaited<ReturnType<typeof startApi>>
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'redress-site-'))
  await mkdir(join(folder, 'cases'))
  await mkdir(join(folder, '_next', 'static'), { recursive: true })
  await writeFile(join(folder, 'index.html'), 'home')
  await writeFile(join(folder, '404.html'), 'no such page')
  await writeFile(join(folder, 'cases', 'index.html'), 'cases')
  await writeFile(join(folder, '_next', 'static', 'a1b2.js'), 'plain')
  await writeFile(join(folder, '_next', 'static', 'a1b2.js.br'), brotliCompressSync('packed'))
  api = await startApi(folder)
})
afterAll(async () => {
  await api.stop()
  await rm(folder, { recursive: true })
})

const get = (path: string) => fetch(api.origin + path)

it('serves the app from the same address as the API', async () => {
  expect(await (await get('/')).text()).toBe('home')
  expect(await (await get('/cases/')).text()).toBe('cases')
  expect(await (await get('/cases')).text()).toBe('cases')
})

it('answers an unknown page with a page and an unknown API address with JSON', async () => {
  const page = await get('/nowhere')
  expect([page.status, await page.text()]).toEqual([404, 'no such page'])
  const call = await get('/api/nowhere')
  expect([call.status, await call.json()]).toEqual([404, { error: { message: 'Not found.' } }])
})

it('lets a browser keep only files whose name changes with their content', async () => {
  expect((await get('/')).headers.get('cache-control')).toBe('no-cache')
  expect((await get('/_next/static/a1b2.js')).headers.get('cache-control')).toContain('immutable')
  expect((await get('/api/cases')).headers.get('cache-control')).toBe('no-store')
})

it('sends the compressed copy to a browser that can read it', async () => {
  const ask = (encoding: string) =>
    fetch(`${api.origin}/_next/static/a1b2.js`, { headers: { 'accept-encoding': encoding } })
  // fetch unpacks it
  expect(await (await ask('br')).text()).toBe('packed')
  expect(await (await ask('identity')).text()).toBe('plain')
})

it('does not let another site show the app in a frame', async () => {
  const { headers } = await get('/cases/')
  expect(headers.get('content-security-policy')).toBe("frame-ancestors 'none'")
  expect(headers.get('x-content-type-options')).toBe('nosniff')
})
