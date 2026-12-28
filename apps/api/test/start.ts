import { PGlite, type Transaction } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'
import { createServer, type AddressInfo } from 'node:net'
import { Pool } from 'pg'
import { buildApp } from '../src/app.ts'
import { asDevice, type Begin, onPool } from '../src/database.ts'

const schema = await readFile(new URL('../schema.sql', import.meta.url), 'utf8')

// CI has a real PostgreSQL. Without one, the tests use PostgreSQL compiled to run inside Node.
export const realDatabase = process.env.DATABASE_URL_TEST

async function startDatabase() {
  if (realDatabase) {
    const pool = new Pool({ connectionString: realDatabase })
    await pool.query('drop schema public cascade; create schema public')
    await pool.query(schema)
    return {
      begin: onPool(pool),
      query: async (sql: string) => (await pool.query(sql)).rows,
      close: () => pool.end(),
    }
  }
  const db = new PGlite()
  await db.exec(schema)
  const begin: Begin = (work) =>
    db.transaction((tx: Transaction) =>
      work(async <Row>(sql: string, params?: unknown[]) => {
        return (await tx.query<Row>(sql, params)).rows
      }),
    )
  return {
    begin,
    query: async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows,
    close: () => db.close(),
  }
}

async function freePort() {
  const server = createServer()
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  await new Promise((resolve) => server.close(resolve))
  return port
}

export async function startApi() {
  const { begin, query, close } = await startDatabase()
  const port = await freePort()
  const origin = `http://127.0.0.1:${port}`
  const app = buildApp(asDevice(begin), origin)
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
