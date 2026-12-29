import { AsyncLocalStorage } from 'node:async_hooks'
import { isDeepStrictEqual } from 'node:util'
import { type Access, contentKeys } from '../src/access.ts'
import { CaseFile, type Saved, type Server } from '../src/case-file.ts'
import { openChange, Waiting } from '../src/changes.ts'
import { type Device, deviceFromCode, newDevice, newRecoveryCode } from '../src/device.ts'
import { hashOf, Refused, type Signed } from '../src/signed.ts'
import { MemoryServer } from './memory-server.ts'

interface Complaint {
  contacts: string[]
}

class Client {
  file?: CaseFile<Complaint>
  disk?: Saved
  // goes up with every crash, so an answer meant for the old process goes nowhere
  life = 0
  busy = 0
  // edits whose promise resolved, so the app told the person they were saved
  confirmed: string[] = []
  readonly name: string
  readonly device: Device
  constructor(name: string, device: Device) {
    this.name = name
    this.device = device
  }
}

class Lost extends Error {}

const seededRandom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// what a piece of running code belongs to
const process = new AsyncLocalStorage<{ client: Client; life: number }>()

// Encryption runs on other threads. Counting it is how a run knows that everyone is waiting, and
// holding some of it back is how something else gets to happen in the middle of an edit or a sync.
let encrypting = 0
let holdBack: (() => Promise<void>) | undefined
const subtle = Object.getPrototypeOf(crypto.subtle)
for (const name of Object.getOwnPropertyNames(subtle)) {
  if (name === 'constructor') continue
  const real = subtle[name]
  subtle[name] = async function (...args: unknown[]) {
    if (process.getStore()) await holdBack?.()
    encrypting++
    return real.apply(this, args).finally(() => encrypting--)
  }
}
async function everyoneWaits() {
  do await new Promise((resolve) => setImmediate(resolve))
  while (encrypting)
}

// honest: loses messages, nothing worse
// careless: also keeps edits from removed devices, and doesn't tell those devices they were removed
// hostile: also cuts, reorders, repeats and changes what it hands out
export type Kind = 'honest' | 'careless' | 'hostile'

export interface Store {
  serverFor(device: Device): Server
  logs(id: string): Promise<{ access: Access; changes: Signed[] }>
  everything(): Promise<string>
}

const inMemory = (memory: MemoryServer): Store => ({
  serverFor: () => memory,
  async logs(id) {
    const { access, changes } = memory.cases.get(id)!
    return { access, changes: [...changes.values()] }
  },
  everything: async () => memory.everything(),
})

// The seed decides who does what, and in which order the network and the disks answer.
export async function simulate(seed: number, kind: Kind, steps = 400, realStore?: Store) {
  const random = seededRandom(seed)
  const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)]!
  const memory = new MemoryServer()
  const store = realStore ?? inMemory(memory)
  const clients: Client[] = []
  const written = new Set<string>()
  const trace: string[] = []
  const problems: string[] = []
  let faults = false

  // every call to the network or a disk waits here until the run lets it through
  const gate: ((fail: boolean) => Promise<void>)[] = []

  const wait = <R>(work: () => Promise<R>, isDisk = false) => {
    const { client, life } = process.getStore()!
    return new Promise<R>((resolve, reject) => {
      gate.push(async (fail) => {
        const sameLife = client.life === life
        // a dead process's request can still reach the server, but its disk write can't
        const arrives = isDisk ? sameLife : !(fail && random() < 0.5)
        const result = arrives ? await work().catch((err: Error) => err) : null
        if (!sameLife) return
        if (fail && !isDisk) reject(new Lost())
        else if (result instanceof Error) reject(result)
        else resolve(result as R)
      })
    })
  }
  holdBack = async () => {
    if (faults && random() < 0.05) await wait(async () => {}, true)
  }

  const lie = (log: Signed[]) => {
    const roll = Math.floor(random() * 6)
    if (roll === 0) return log.slice(0, -1)
    if (roll === 1) return log.toReversed()
    if (roll === 2) return [...log, ...log]
    if (roll === 3) return log.filter(() => random() < 0.7)
    if (roll === 4 && log.length) {
      const broken = pick(log)
      const at = Math.floor(random() * broken.text.length)
      const text = `${broken.text.slice(0, at)}${pick(['0', 'A', '"'])}${broken.text.slice(at + 1)}`
      return log.map((item) => (item === broken ? { ...item, text } : item))
    }
    return log
  }

  const serverFor = (client: Client): Server => ({
    pull: (id, after) =>
      wait(async () => {
        const answer = structuredClone(await store.serverFor(client.device).pull(id, { ...after }))
        if (kind !== 'honest') {
          const entries = memory.cases.get(id)?.access.entries ?? []
          const removedAt = entries.findIndex(({ body }) => body.remove.includes(client.device.id))
          if (removedAt >= 0) {
            answer.entries = answer.entries.slice(0, Math.max(0, removedAt - after.entries))
          }
        }
        if (kind !== 'hostile' || !faults) return answer
        return { entries: lie(answer.entries), changes: lie(answer.changes) }
      }),
    addEntry: (id, entry) => wait(() => store.serverFor(client.device).addEntry(id, entry)),
    addChanges: (id, changes) =>
      wait(async () => {
        if (kind === 'honest') return store.serverFor(client.device).addChanges(id, changes)
        const { changes: kept } = memory.cases.get(id)!
        for (const change of changes) kept.set(await hashOf(change.text), change)
        return true
      }),
  })

  const saveFor = (client: Client) => (saved: Saved) => {
    const copy = structuredClone(saved)
    return wait(async () => void (client.disk = copy), true)
  }

  function start(client: Client, name: string, work: () => Promise<unknown>) {
    trace.push(`${client.name} ${name}`)
    const { life } = client
    client.busy++
    const finish = () => {
      if (client.life === life) client.busy--
    }
    process.run({ client, life }, work).then(finish, (err: Error) => {
      if (!(err instanceof Lost || err instanceof Refused)) problems.push(`${name}: ${err.stack}`)
      finish()
    })
  }

  async function drain() {
    await everyoneWaits()
    while (gate.length) {
      await gate.shift()!(false)
      await everyoneWaits()
    }
  }

  async function newClient() {
    const client = new Client(`device ${clients.length}`, await newDevice())
    clients.push(client)
    return client
  }

  async function crash(client: Client) {
    trace.push(`${client.name} crashes`)
    client.life++
    client.busy = 0
    client.file =
      client.disk && (await CaseFile.load(client.device, id, client.disk, saveFor(client)))
  }

  let code = await newRecoveryCode()
  const first = await newClient()
  start(first, 'creates the case', async () => {
    const { card } = await deviceFromCode(code)
    first.file = await CaseFile.create<Complaint>(first.device, card, saveFor(first))
    await first.file.edit((doc) => void (doc.contacts = []))
    await first.file.sync(serverFor(first))
  })
  await drain()
  const { id } = first.file!

  async function step() {
    if (gate.length && random() < 0.5) {
      const [call] = gate.splice(Math.floor(random() * gate.length), 1)
      return call!(faults && random() < 0.2)
    }
    const client = pick(clients)
    const { file } = client
    if (random() < 0.05) return crash(client)
    if (client.busy > 2) return
    if (!file) {
      if (client.busy) return
      return start(client, 'opens the case', async () => {
        client.file = await CaseFile.open(client.device, id, serverFor(client), saveFor(client))
      })
    }

    const roll = random()
    if (roll < 0.35) {
      const note = `note-${written.size}-end`
      written.add(note)
      start(client, `writes ${note}`, async () => {
        if (!file.doc.contacts) return
        await file.edit((doc) => void doc.contacts.push(note))
        client.confirmed.push(note)
      })
    } else if (roll < 0.8) {
      start(client, 'syncs', () => file.sync(serverFor(client)))
    } else if (roll < 0.88 && clients.length < 5) {
      const { name, device } = await newClient()
      const role = pick(['owner', 'helper'] as const)
      start(client, `adds ${name} as ${role}`, () =>
        file.add(serverFor(client), { card: device.card, role }, device.id),
      )
    } else if (roll < 0.97) {
      const { name, device } = pick(clients)
      start(client, `removes ${name}`, () => file.remove(serverFor(client), device.id))
    } else if (clients.length < 5) {
      const newest = await newClient()
      const [used, next] = [await deviceFromCode(code), await newRecoveryCode()]
      const { card } = await deviceFromCode(next)
      start(newest, 'uses the recovery code', async () => {
        const recovery = await CaseFile.open<Complaint>(used, id, serverFor(newest))
        await recovery.recover(serverFor(newest), newest.device.card, card)
        code = next
      })
    }
  }

  faults = true
  for (let i = 0; i < steps; i++) {
    await step()
    await everyoneWaits()
  }
  faults = false
  await drain()
  holdBack = undefined

  const check = (holds: boolean, problem: string) => {
    if (!holds) problems.push(problem)
  }
  const { access } = await store.logs(id)
  const members = clients.filter(({ device, file }) => file && access.members.has(device.id))
  if (kind !== 'hostile') {
    for (const client of [...members, ...members]) {
      start(client, 'syncs at the end', () => client.file!.sync(serverFor(client)))
      await drain()
    }
    for (const { name, file, device, disk, confirmed } of members) {
      const same = isDeepStrictEqual(file!.doc, members[0]!.file!.doc)
      check(same, `${name} and ${members[0]!.name} ended up with different files`)
      for (const note of confirmed) {
        check(file!.doc.contacts.includes(note), `${name} lost its own ${note}`)
      }
      const reloaded = await CaseFile.load<Complaint>(device, id, disk!)
      check(isDeepStrictEqual(reloaded.doc, file!.doc), `${name} reloads as something else`)
    }
  }

  for (const { name, file } of clients) {
    const contacts = file?.doc.contacts ?? []
    check(new Set(contacts).size === contacts.length, `${name} has an edit twice`)
    check(new Set(contacts).isSubsetOf(written), `${name} shows something nobody wrote`)
  }
  const { changes } = await store.logs(id)
  const stored = await store.everything()
  check(!stored.includes('note-') && !stored.includes('contacts'), 'the server can read an edit')

  for (const { name, device } of clients) {
    const keys = await contentKeys(access, device)
    const lastSeen = access.entries.findLastIndex(({ body }) => device.id in body.keys)
    for (const change of changes) {
      const at = access.entries.findIndex(({ hash }) => hash === JSON.parse(change.text).access)
      const canRead = await openChange(id, access, keys, change).then(
        () => true,
        (err) => !(err instanceof Waiting),
      )
      check(canRead === at <= lastSeen, `${name} ${canRead ? 'can' : "can't"} read edit ${at}`)
    }
  }
  const size = { clients: clients.length, edits: changes.length, entries: access.entries.length }
  return { problems, trace, ...size }
}
