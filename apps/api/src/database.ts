import type { Pool, QueryResultRow } from 'pg'

export type Query = <Row>(sql: string, params?: unknown[]) => Promise<Row[]>
export type Begin = <Result>(work: (query: Query) => Promise<Result>) => Promise<Result>
export type AsDevice = ReturnType<typeof asDevice>

export const onPool =
  (pool: Pool): Begin =>
  async (work) => {
    const client = await pool.connect()
    try {
      await client.query('begin')
      const result = await work(
        async <Row>(sql: string, params?: unknown[]) =>
          (await client.query<QueryResultRow>(sql, params)).rows as Row[],
      )
      await client.query('commit')
      client.release()
      return result
    } catch (err) {
      // closing the connection also rolls back, and works when the connection itself is the problem
      client.release(true)
      throw err
    }
  }

// Every query goes through here, so the policies in schema.sql always know whose rows to show.
export const asDevice =
  (begin: Begin) =>
  <Result>(device: string, mode: 'read' | 'write', work: (query: Query) => Promise<Result>) =>
    begin(async (query) => {
      // both logs from the same moment, or an edit could arrive without the entry it needs
      if (mode === 'read') {
        await query('set transaction isolation level repeatable read, read only')
      }
      await query('set local role redress_api')
      await query("select set_config('app.device', $1, true)", [device])
      return work(query)
    })
