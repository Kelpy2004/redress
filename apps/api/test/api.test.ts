import { CaseFile } from '@redress/casefile'
import { contentKeys, extend, writeEntry } from '@redress/casefile/access'
import { sealChange } from '@redress/casefile/changes'
import { type Device, deviceFromCode, newDevice, newRecoveryCode } from '@redress/casefile/device'
import { connect } from '@redress/casefile/http'
import { signRequest } from '@redress/casefile/request'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { asDevice } from '../src/database.ts'
import { realDatabase, startApi } from './start.ts'

interface Complaint {
  contacts: string[]
}

let api: Awaited<ReturnType<typeof startApi>>
beforeAll(async () => {
  api = await startApi()
})
afterAll(() => api.stop())

let phone: Device
let code: string
let onPhone: CaseFile<Complaint>
const server = (device: Device) => connect(api.origin, device)
const write = (file: CaseFile<Complaint>, note: string) =>
  file.edit((doc) => void doc.contacts.push(note))

beforeEach(async () => {
  phone = await newDevice()
  code = await newRecoveryCode()
  onPhone = await CaseFile.create<Complaint>(phone, (await deviceFromCode(code)).card)
  await onPhone.edit((doc) => void (doc.contacts = ['called them']))
  await onPhone.sync(server(phone))
})

async function join(role: 'owner' | 'helper') {
  const device = await newDevice()
  await onPhone.add(server(phone), { card: device.card, role }, device.id)
  return { device, file: await CaseFile.open<Complaint>(device, onPhone.id, server(device)) }
}

const count = async (table: string) =>
  Number((await api.query(`select count(*) as n from ${table}`))[0]!.n)

describe('syncing through the API', () => {
  it('brings two devices to the same file', async () => {
    const { device, file } = await join('owner')
    await Promise.all([write(onPhone, 'from the phone'), write(file, 'from the laptop')])
    await onPhone.sync(server(phone))
    await file.sync(server(device))
    await onPhone.sync(server(phone))
    expect(onPhone.doc.contacts.toSorted()).toEqual([
      'called them',
      'from the laptop',
      'from the phone',
    ])
    expect(file.doc).toEqual(onPhone.doc)
  })

  it('finds the cases a recovery code opens', async () => {
    const recovery = await deviceFromCode(code)
    expect(await server(recovery).cases()).toEqual([onPhone.id])
    const tablet = await newDevice()
    const next = await deviceFromCode(await newRecoveryCode())
    const file = await CaseFile.open<Complaint>(recovery, onPhone.id, server(recovery))
    await file.recover(server(recovery), tablet.card, next.card)
    expect(await server(recovery).cases()).toEqual([])
    const onTablet = await CaseFile.open<Complaint>(tablet, onPhone.id, server(tablet))
    expect(onTablet.doc.contacts).toEqual(['called them'])
  })

  it('tells a removed device that it was removed, and nothing after that', async () => {
    const { device, file } = await join('helper')
    await onPhone.remove(server(phone), device.id)
    await write(onPhone, 'after')
    await onPhone.sync(server(phone))
    await join('helper')
    expect(await file.sync(server(device))).toMatchObject({ removed: true })
    const { entries, changes } = await server(device).pull(onPhone.id, { entries: 0, changes: 0 })
    expect(entries).toHaveLength(3)
    expect(changes).toHaveLength(0)
  })

  it('stores nothing readable', async () => {
    const tables = await Promise.all(
      ['cases', 'members', 'entries', 'changes'].map((table) =>
        api.query(`select * from ${table}`),
      ),
    )
    expect(tables.every((rows) => rows.length)).toBe(true)
    expect(JSON.stringify(tables)).not.toMatch(/called them|contacts/)
  })

  it('sends more edits than fit in one request', async () => {
    const access = await accessOf(onPhone)
    const keys = await contentKeys(access, phone)
    const edits = Array.from({ length: 8 }, () =>
      sealChange(onPhone.id, access, phone, keys, new Uint8Array(300_000)),
    )
    expect(await server(phone).addChanges(onPhone.id, await Promise.all(edits))).toBe(true)
    expect(await sentTo(onPhone)).toHaveLength(9)
  })
})

describe('a request', () => {
  const path = () => `/api/cases/${onPhone.id}?entries=0&changes=0`
  const send = async (
    signed: Partial<Parameters<typeof signRequest>[1]>,
    device = phone,
    url = path(),
  ) => {
    const request = { origin: api.origin, method: 'GET', path: path(), at: Date.now(), body: '' }
    const authorization = await signRequest(device, { ...request, ...signed })
    return fetch(api.origin + url, { headers: { authorization } })
  }

  it('works when it is signed for this server, this address and this minute', async () => {
    expect((await send({})).status).toBe(200)
  })

  it.each([
    ['another server', { origin: 'https://evil.example' }],
    ['another address', { path: '/api/cases' }],
    ['another method', { method: 'POST' }],
    ['another body', { body: '{}' }],
    ['ten minutes ago', { at: Date.now() - 600_000 }],
    ['ten minutes from now', { at: Date.now() + 600_000 }],
  ])('is refused when it was signed for %s', async (_, signed) => {
    const response = await send(signed)
    expect(response.status).toBe(401)
    expect(await response.json()).toEqual({ error: { message: expect.any(String) } })
  })

  it('is refused without a signature, or with one from other keys', async () => {
    expect((await fetch(api.origin + path())).status).toBe(401)
    const other = await newDevice()
    expect((await send({}, { ...phone, signing: other.signing })).status).toBe(401)
  })
})

describe('pairing a device', () => {
  it('finds the public keys of a new device by the id on its screen', async () => {
    const laptop = await newDevice()
    expect(await server(phone).card(laptop.id)).toBeNull()
    await server(laptop).publish()
    await server(laptop).publish()
    expect(await server(phone).card(laptop.id)).toEqual(laptop.card)
  })

  it('stores no keys under the id of another device', async () => {
    const [laptop, attacker] = [await newDevice(), await newDevice()]
    const pretending = { ...attacker, card: laptop.card }
    await expect(server(pretending).publish()).rejects.toThrow('401')
    await expect(server({ ...laptop, id: attacker.id }).publish()).resolves.not.toThrow()
    expect(await server(phone).card(attacker.id)).toBeNull()
  })
})

describe('other people', () => {
  it('get the same answer for a case that exists and one that does not', async () => {
    const stranger = server(await newDevice())
    const start = { entries: 0, changes: 0 }
    const real = await stranger.pull(onPhone.id, start)
    expect(real).toEqual({ entries: [], changes: [] })
    expect(await stranger.pull('0'.repeat(64), start)).toEqual(real)
  })

  it('cannot add themselves', async () => {
    const stranger = await newDevice()
    const access = await accessOf(onPhone)
    const add = [{ card: stranger.card, role: 'owner' as const }]
    const entry = await writeEntry(access, phone, { add, remove: [], heads: [] })
    expect(await server(stranger).addEntry(onPhone.id, entry)).toBe(false)
    expect(await server(stranger).cases()).toEqual([])
    expect((await accessOf(onPhone)).head).toBe(access.head)
  })

  it("cannot pass on someone else's signature", async () => {
    const { device } = await join('owner')
    const access = await accessOf(onPhone)
    const edit = await sealChange(
      onPhone.id,
      access,
      phone,
      await contentKeys(access, phone),
      new Uint8Array(1),
    )
    const entry = await writeEntry(access, phone, { add: [], remove: [device.id], heads: [] })
    await expect(server(device).addChanges(onPhone.id, [edit])).rejects.toThrow('422')
    await expect(server(device).addEntry(onPhone.id, entry)).rejects.toThrow('422')
  })

  it('cannot write once they are removed', async () => {
    const { device } = await join('helper')
    const access = await accessOf(onPhone)
    const edit = await sealChange(
      onPhone.id,
      access,
      device,
      await contentKeys(access, device),
      new Uint8Array(1),
    )
    await onPhone.remove(server(phone), device.id)
    const before = await count('changes')
    await expect(server(device).addChanges(onPhone.id, [edit])).rejects.toThrow('422')
    expect(await count('changes')).toBe(before)
  })
})

describe('the logs', () => {
  it('take no edit locked before the last access change', async () => {
    const access = await accessOf(onPhone)
    const keys = await contentKeys(access, phone)
    const edit = await sealChange(onPhone.id, access, phone, keys, new Uint8Array(1))
    await join('helper')
    expect(await server(phone).addChanges(onPhone.id, [edit])).toBe(false)
    expect(await sentTo(onPhone)).toHaveLength(1)
  })

  it('start only under the id of their first entry', async () => {
    const add = [{ card: phone.card, role: 'owner' as const }]
    const first = await writeEntry(null, phone, { add, remove: [], heads: [] })
    await expect(server(phone).addEntry('0'.repeat(64), first)).rejects.toThrow('422')
    expect(await server(phone).cases()).toEqual([onPhone.id])
  })
})

describe('the database itself', () => {
  it('returns only your rows to a query that forgot its filter', async () => {
    const other = await newDevice()
    const file = await CaseFile.create<Complaint>(other, (await deviceFromCode(code)).card)
    await file.edit((doc) => void (doc.contacts = []))
    await file.sync(server(other))
    expect(await count('cases')).toBeGreaterThan(1)

    const inTransaction = asDevice(api.begin)
    for (const table of ['cases', 'members', 'entries', 'changes']) {
      const column = table === 'cases' ? 'id' : 'case_id'
      const rows = await inTransaction(other.id, 'read', (query) =>
        query<{ id: string }>(`select distinct ${column} as id from ${table}`),
      )
      expect(rows).toEqual([{ id: file.id }])
    }
  })

  it('refuses rows in a case of someone else', async () => {
    const stranger = await newDevice()
    const inTransaction = asDevice(api.begin)
    const attempts: [string, unknown[]][] = [
      ['insert into members (case_id, device_id) values ($1, $2)', [onPhone.id, stranger.id]],
      [
        `insert into changes (case_id, position, hash, text, signature) values ($1, 99, 'h', 't', 's')`,
        [onPhone.id],
      ],
      [
        `insert into entries (case_id, position, text, signature) values ($1, 99, 't', 's')`,
        [onPhone.id],
      ],
    ]
    for (const [sql, params] of attempts) {
      const attempt = inTransaction(stranger.id, 'write', (query) => query(sql, params))
      await expect(attempt).rejects.toThrow('row-level security')
    }
    // no filter, because one would also bring in the rule for reading
    await inTransaction(stranger.id, 'write', (query) =>
      query('update cases set change_count = -1'),
    )
    expect(await api.query('select id from cases where change_count = -1')).toEqual([])
  })

  it('reads both logs from the same moment', async () => {
    const [mode] = await asDevice(api.begin)(phone.id, 'read', (query) =>
      query('show transaction_isolation'),
    )
    expect(mode).toEqual({ transaction_isolation: 'repeatable read' })
  })

  it('stores a change once however often it arrives', async () => {
    const sent = await sentTo(onPhone)
    const before = await count('changes')
    expect(await server(phone).addChanges(onPhone.id, sent)).toBe(true)
    expect(await count('changes')).toBe(before)
  })

  // PostgreSQL inside Node has one connection, so only a real one can get this wrong
  it.skipIf(!realDatabase)('gives every edit its own place when many arrive at once', async () => {
    const files = [{ device: phone, file: onPhone }, await join('owner'), await join('owner')]
    await onPhone.sync(server(phone))
    for (let round = 0; round < 20; round++) {
      await Promise.all(
        files.map(async ({ device, file }, i) => {
          await write(file, `${round}-${i}`)
          await file.sync(server(device))
        }),
      )
    }
    for (const { device, file } of files) await file.sync(server(device))
    for (const { file } of files) expect(file.doc.contacts).toHaveLength(61)
    const { changes } = await server(phone).pull(onPhone.id, { entries: 0, changes: 0 })
    expect(changes).toHaveLength(61)
  })
})

async function accessOf(file: CaseFile<Complaint>) {
  const { entries } = await server(phone).pull(file.id, { entries: 0, changes: 0 })
  let access = await extend(null, entries[0]!)
  for (const entry of entries.slice(1)) access = await extend(access, entry)
  return access
}

const sentTo = async (file: CaseFile<Complaint>) =>
  (await server(phone).pull(file.id, { entries: 0, changes: 0 })).changes
