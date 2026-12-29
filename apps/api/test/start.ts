import { createServer, type AddressInfo } from 'node:net'
import { Pool } from 'pg'
import { embedded, schema } from '../scripts/embedded.ts'
import { buildApp } from '../src/app.ts'
import { asDevice, onPool } from '../src/database.ts'

// CI has a real PostgreSQL. Without one, the tests use the embedded one.
export const realDatabase = process.env.DATABASE_URL_TEST

async function startDatabase() {
  if (!realDatabase) return embedded()
  const pool = new Pool({ connectionString: realDatabase })
  await pool.query('drop schema public cascade; create schema public')
  await pool.query(schema)
  return {
    begin: onPool(pool),
    query: async (sql: string) => (await pool.query(sql)).rows,
    close: () => pool.end(),
  }
}

async function freePort() {
  const server = createServer()
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  await new Promise((resolve) => server.close(resolve))
  return port
}

export async function startApi(site?: string) {
  const { begin, query, close } = await startDatabase()
  const port = await freePort()
  const origin = `http://127.0.0.1:${port}`
  const app = buildApp(asDevice(begin), origin, site)
  await app.listen({ port, host: '127.0.0.1' })
  return {
    origin,
    begin,
    query,
    stop: async () => {
      await app.close()
      await close()
    },
  }
}
