import { extend } from '@redress/casefile/access'
import { connect } from '@redress/casefile/http'
import type { Signed } from '@redress/casefile/signed'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { simulate, type Store } from '../../../packages/casefile/test/simulate.ts'
import { startApi } from './start.ts'

let api: Awaited<ReturnType<typeof startApi>>
beforeAll(async () => {
  api = await startApi()
})
afterAll(() => api.stop())

const store: Store = {
  serverFor: (device) => connect(api.origin, device),
  async logs(id) {
    const read = (table: string) =>
      api.query(
        `select text, signature from ${table} where case_id = '${id}' order by position`,
      ) as Promise<unknown> as Promise<Signed[]>
    const [first, ...rest] = await read('entries')
    let access = await extend(null, first!)
    for (const entry of rest) access = await extend(access, entry)
    return { access, changes: await read('changes') }
  },
  async everything() {
    const tables = ['cases', 'members', 'entries', 'changes']
    return JSON.stringify(
      await Promise.all(tables.map((table) => api.query(`select * from ${table}`))),
    )
  },
}

it('loses nothing over 8 random runs with lost messages and crashes', async () => {
  for (let seed = 1; seed <= 8; seed++) {
    const { problems } = await simulate(seed, 'honest', 400, store)
    expect({ seed, problems }).toEqual({ seed, problems: [] })
  }
}, 120_000)
