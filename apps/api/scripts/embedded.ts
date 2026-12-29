import { PGlite, type Transaction } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'
import type { Begin } from '../src/database.ts'

export const schema = await readFile(new URL('../schema.sql', import.meta.url), 'utf8')

// PostgreSQL compiled to run inside Node, for trying the app and testing it with nothing installed
export async function embedded(folder?: string) {
  const db = new PGlite(folder)
  const { rows } = await db.query<{ found: string | null }>(`select to_regclass('cases') as found`)
  if (!rows[0]!.found) await db.exec(schema)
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
