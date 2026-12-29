import * as A from '@automerge/automerge'
import { type Access, contentKeys, extend, type Member, writeEntry } from './access.ts'
import { accepted, type Change, decode, openChange, sealChange, Waiting } from './changes.ts'
import { type Card, type Device, idOf } from './device.ts'
import { hashOf, Refused, type Signed } from './signed.ts'

export interface Cursor {
  entries: number
  changes: number
}

// it stores both logs and passes them on. nothing it answers is trusted
export interface Server {
  pull(caseId: string, after: Cursor): Promise<{ entries: Signed[]; changes: Signed[] }>
  // both answer false when the access log has moved on
  addEntry(caseId: string, entry: Signed): Promise<boolean>
  addChanges(caseId: string, changes: Signed[]): Promise<boolean>
}

// everything a device keeps on disk. the edits in it are as encrypted as they are on the server
export interface Saved {
  entries: Signed[]
  changes: Signed[]
  unsent: Signed[]
  cursor: Cursor
}
type Save = (saved: Saved) => Promise<void>

const maxTries = 10

export class CaseFile<T> {
  readonly id: string
  readonly #device: Device
  readonly #save: Save
  #doc!: A.Doc<T>
  #applied = new Set<string>()

  #entries: Signed[] = []
  #access!: Access
  #keys = new Map<string, Uint8Array<ArrayBuffer>>()

  #changes: Signed[] = []
  #waiting: Signed[] = []
  #known = new Map<string, Change>()
  #unsent = new Map<string, Signed | null>()
  #cursor: Cursor = { entries: 0, changes: 0 }

  #refused = 0
  #incomplete = false
  #saving = Promise.resolve()
  #syncing: Promise<unknown> = Promise.resolve()

  private constructor(id: string, device: Device, save: Save) {
    this.id = id
    this.#device = device
    this.#save = save
    this.#startOver()
  }

  static async create<T>(device: Device, recovery: Card, save: Save = async () => {}) {
    const add: Member[] = [
      { card: device.card, role: 'owner' },
      { card: recovery, role: 'recovery' },
    ]
    const entry = await writeEntry(null, device, { add, remove: [], heads: [] })
    const file = new CaseFile<T>(await hashOf(entry.text), device, save)
    await file.#follow(entry)
    await file.#store()
    return file
  }

  static async open<T>(device: Device, id: string, server: Server, save: Save = async () => {}) {
    const file = new CaseFile<T>(id, device, save)
    await file.sync(server)
    return file
  }

  static async load<T>(device: Device, id: string, saved: Saved, save: Save = async () => {}) {
    const file = new CaseFile<T>(id, device, save)
    for (const entry of saved.entries) await file.#follow(entry)
    file.#cursor = { ...saved.cursor }
    file.#changes = [...saved.changes]
    file.#waiting = [...saved.changes]
    for (const signed of saved.unsent) {
      const change = await openChange(id, file.#access, file.#keys, signed)
      file.#known.set(change.hash, change)
      file.#unsent.set(change.hash, signed)
    }
    await file.#openWaiting()
    return file
  }

  get doc() {
    return this.#doc
  }

  get members() {
    return this.#access.members
  }

  // with the devices that were removed
  get everyone() {
    return this.#access.everyone
  }

  get unsent() {
    return this.#unsent.size
  }

  async edit(change: (doc: T) => void) {
    this.#mustHaveAccess()
    const next = A.change(this.#doc, change)
    if (next === this.#doc) return
    this.#doc = next
    const { id } = this.#device
    const written = decode(new Uint8Array(A.getLastLocalChange(next)!), id)
    this.#known.set(written.hash, written)
    this.#applied.add(written.hash)
    this.#unsent.set(written.hash, null)
    await this.#store()
  }

  // one at a time, or two of them would take the same edits from the server
  sync(server: Server) {
    const turn = this.#syncing.then(() => this.#sync(server))
    this.#syncing = turn.catch(() => {})
    return turn
  }

  // `id` has to come from the new device's own screen, not from the server
  async add(server: Server, member: Member, id: string) {
    if ((await idOf(member.card)) !== id) {
      throw new Refused('These keys do not belong to the id on the other screen.')
    }
    await this.#changeAccess(server, () => {
      return this.#access.everyone.has(id) ? null : { add: [member], remove: [] }
    })
  }

  async remove(server: Server, id: string) {
    await this.#changeAccess(server, () => {
      return this.#access.members.has(id) ? { add: [], remove: [id] } : null
    })
  }

  // for a file opened with the recovery code. every lost device goes, and so does the used code
  async recover(server: Server, card: Card, recovery: Card) {
    const id = await idOf(card)
    await this.#changeAccess(server, () => {
      if (this.#access.everyone.has(id)) return null
      const lost = [...this.#access.members].filter(([, { role }]) => role !== 'helper')
      return {
        add: [
          { card, role: 'owner' },
          { card: recovery, role: 'recovery' },
        ],
        remove: lost.map(([lostId]) => lostId),
      }
    })
  }

  async #changeAccess(server: Server, plan: () => { add: Member[]; remove: string[] } | null) {
    for (let tries = 0; tries < maxTries; tries++) {
      await this.sync(server)
      const change = plan()
      if (!change) return
      this.#mustHaveAccess()
      const heads = change.remove.length ? A.getHeads(this.#doc) : []
      const entry = await writeEntry(this.#access, this.#device, { ...change, heads })
      await server.addEntry(this.id, entry)
    }
    throw new Refused('The server keeps refusing the change.')
  }

  async #sync(server: Server) {
    for (let tries = 0; tries < maxTries; tries++) {
      await this.#pull(server)
      if (!this.#hasAccess()) return this.#status()
      if (!this.#cursor.entries) {
        await server.addEntry(this.id, this.#entries[0]!)
        continue
      }
      // an edit stays unsent until it comes back, so one the server loses is sent again
      const unsent = await this.#sealUnsent()
      if (!unsent.length) return this.#status()
      if (await server.addChanges(this.id, unsent)) {
        await this.#pull(server)
        return this.#status()
      }
    }
    throw new Refused('The server keeps refusing edits.')
  }

  #status() {
    return {
      removed: !this.#hasAccess(),
      incomplete: this.#incomplete || this.#waiting.length > 0,
      refused: this.#refused,
    }
  }

  async #pull(server: Server) {
    const { entries, changes } = await server.pull(this.id, this.#cursor)
    for (const entry of entries) {
      const mine = this.#entries[this.#cursor.entries]
      if (!mine) await this.#follow(entry)
      else if (mine.text !== entry.text) throw new Refused('The server has another log.')
      this.#cursor.entries++
    }
    if (!this.#entries.length) throw new Refused('The server does not have this case.')
    this.#changes.push(...changes)
    this.#waiting.push(...changes)
    this.#cursor.changes += changes.length
    await this.#openWaiting()
    await this.#store()
  }

  async #follow(entry: Signed) {
    const access = await extend(this.#access ?? null, entry)
    if (access.entries[0]!.hash !== this.id) throw new Refused('This is another case.')
    this.#keys = await contentKeys(access, this.#device)
    this.#access = access
    this.#entries.push(entry)
  }

  async #openWaiting() {
    const waiting = this.#waiting
    this.#waiting = []
    for (const signed of waiting) {
      try {
        const change = await openChange(this.id, this.#access, this.#keys, signed)
        this.#known.set(change.hash, change)
        this.#unsent.delete(change.hash)
      } catch (err) {
        if (err instanceof Waiting) this.#waiting.push(signed)
        else if (err instanceof Refused) this.#refused++
        else throw err
      }
    }
    this.#refresh()
  }

  #refresh() {
    const { taken, incomplete } = accepted(this.#known, this.#access)
    this.#incomplete = incomplete
    const now = new Set(taken.keys())
    // Automerge can't take an edit out again
    if (!this.#applied.isSubsetOf(now)) this.#startOver()
    const fresh = [...taken.values()].filter(({ hash }) => !this.#applied.has(hash))
    ;[this.#doc] = A.applyChanges(
      this.#doc,
      fresh.map(({ bytes }) => bytes),
    )
    this.#applied = now
  }

  // a new name each time, so an old copy of the file can't lead to two edits with the same number
  #startOver() {
    const session = crypto.getRandomValues(new Uint8Array(8)).toHex()
    this.#doc = A.init<T>({ actor: this.#device.id + session })
    this.#applied = new Set()
  }

  // locks every unsent edit with the newest key, unless this device has been removed and has none
  async #sealUnsent() {
    for (const [hash, sealed] of this.#unsent) {
      const access = this.#access
      if (!this.#hasAccess() || (sealed && JSON.parse(sealed.text).access === access.head)) continue
      const { bytes } = this.#known.get(hash)!
      this.#unsent.set(hash, await sealChange(this.id, access, this.#device, this.#keys, bytes))
    }
    return [...this.#unsent.values()].filter((sealed) => sealed !== null)
  }

  #hasAccess = () => this.#access.members.has(this.#device.id)

  #mustHaveAccess() {
    if (!this.#hasAccess()) throw new Refused('This device no longer has access.')
  }

  // Edits are locked here and not in edit(), where a second one could be ready and saved before the
  // first one it builds on.
  #store() {
    const turn = this.#saving.then(async () => {
      const unsent = await this.#sealUnsent()
      await this.#save({
        entries: this.#entries,
        changes: this.#changes,
        unsent,
        cursor: this.#cursor,
      })
    })
    this.#saving = turn.catch(() => {})
    return turn
  }
}
