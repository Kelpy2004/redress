import { CaseFile, type Saved } from '@redress/casefile'
import { type Card, type Device, deviceFromCode, newDevice } from '@redress/casefile/device'
import { connect } from '@redress/casefile/http'
import { hashOf, Refused } from '@redress/casefile/signed'
import type { Complaint } from './complaint.ts'

// where this device keeps its keys and its encrypted files
export interface Shelf {
  all(): Promise<[string, unknown][]>
  put(key: string, value: unknown): Promise<void>
  clear(): Promise<void>
}

interface Kept {
  device: Device
  // for the first case. later ones take it from a case that's already there
  recovery: Card | null
  // the used recovery code, kept until every case it opens is back
  lost: Device | null
}

type File = CaseFile<Complaint>
type Status = 'syncing' | 'synced' | 'offline' | 'failed'

const isOffline = (err: unknown) =>
  err instanceof TypeError || (err instanceof DOMException && err.name === 'TimeoutError')

// Every case on this device. It keeps them in step with the server and with the person's other devices.
export class Desk {
  readonly me: Device
  status: Status = 'syncing'
  version = 0
  readonly #origin: string
  readonly #shelf: Shelf
  readonly #save: (saved: Saved) => Promise<void>
  readonly #files = new Map<string, File>()
  readonly #damaged = new Set<string>()
  readonly #listeners = new Set<() => void>()
  #kept: Kept
  #syncing: Promise<void> | null = null

  private constructor(shelf: Shelf, origin: string, kept: Kept) {
    this.me = kept.device
    this.#shelf = shelf
    this.#origin = origin
    this.#kept = kept
    this.#save = async (saved) => shelf.put(`case:${await hashOf(saved.entries[0]!.text)}`, saved)
  }

  static async open(shelf: Shelf, origin: string) {
    const kept = new Map(await shelf.all())
    const me = kept.get('me') as Kept | undefined
    if (!me) return null
    const desk = new Desk(shelf, origin, me)
    for (const [key, saved] of kept) {
      if (!key.startsWith('case:')) continue
      const id = key.slice('case:'.length)
      desk.#files.set(id, await CaseFile.load(me.device, id, saved as Saved, desk.#save))
    }
    return desk
  }

  // without a recovery card, for a device that is about to be linked to another one
  static async start(
    shelf: Shelf,
    origin: string,
    recovery: Card | null,
    lost: Device | null = null,
  ) {
    const me: Kept = { device: await newDevice(), recovery, lost }
    await shelf.clear()
    await shelf.put('me', me)
    return new Desk(shelf, origin, me)
  }

  static async restore(shelf: Shelf, origin: string, code: string, nextCode: string) {
    const lost = await deviceFromCode(code)
    const { card } = await deviceFromCode(nextCode)
    const ids = await connect(origin, lost).cases()
    if (!ids.length)
      throw new Refused('This code opens no cases. A newer code may have replaced it.')
    const desk = await Desk.start(shelf, origin, card, lost)
    await desk.sync()
    return desk
  }

  erase = () => this.#shelf.clear()

  subscribe = (listener: () => void) => {
    this.#listeners.add(listener)
    return () => void this.#listeners.delete(listener)
  }

  #changed() {
    this.version++
    for (const listener of this.#listeners) listener()
  }

  get cases() {
    const files = [...this.#files].map(([id, file]) => ({
      id,
      doc: file.doc,
      role: file.members.get(this.me.id)?.role,
      removed: !file.members.has(this.me.id),
      damaged: this.#damaged.has(id),
    }))
    // a case can arrive before its first edit, and is empty until then
    return files.filter(({ doc }) => doc.contacts)
  }

  get unsent() {
    return [...this.#files.values()].reduce((sum, { unsent }) => sum + unsent, 0)
  }

  get canAdd() {
    return this.#recoveryCard() !== null
  }

  get devices() {
    const { mine, gone } = this.#ownDevices()
    const ids = new Set([this.me.id, ...mine.keys()]).difference(gone)
    return [...ids].map((id) => ({ id, name: this.#nameOf(id) }))
  }

  helpers(id: string) {
    const { members } = this.#files.get(id)!
    return [...members]
      .filter(([, { role }]) => role === 'helper')
      .map(([helper]) => ({ id: helper, name: this.#nameOf(helper) }))
  }

  async addCase(complaint: Complaint) {
    const recovery = this.#recoveryCard()
    if (!recovery) throw new Refused('Link this device first.')
    const file = await CaseFile.create<Complaint>(this.me, recovery, this.#save)
    await file.edit((doc) => void Object.assign(doc, complaint))
    this.#files.set(file.id, file)
    this.#changed()
    return file.id
  }

  async change(id: string, change: (doc: Complaint) => void) {
    await this.#files.get(id)!.edit(change)
    this.#changed()
  }

  // `id` has to be read from the other device's own screen
  async link(id: string, name: string) {
    const files = this.#owned()
    if (!files.length) throw new Refused('Add a case first, so there is something to share.')
    await this.#add(files, id, name, 'owner')
  }

  async unlink(id: string) {
    const server = connect(this.#origin, this.me)
    for (const file of this.#owned()) {
      if (file.members.has(id)) await file.remove(server, id)
    }
    this.#changed()
  }

  share = (caseId: string, id: string, name: string) =>
    this.#add([this.#files.get(caseId)!], id, name, 'helper')

  async stopSharing(caseId: string, id: string) {
    await this.#files.get(caseId)!.remove(connect(this.#origin, this.me), id)
    this.#changed()
  }

  sync() {
    this.#syncing ??= this.#syncAll()
      .then(() => (this.status = this.#damaged.size ? 'failed' : 'synced'))
      .catch((err: unknown) => (this.status = isOffline(err) ? 'offline' : 'failed'))
      .then(() => {
        this.#syncing = null
        this.#changed()
      })
    return this.#syncing
  }

  async #syncAll() {
    const server = connect(this.#origin, this.me)
    await server.publish()
    if (this.#kept.lost) await this.#takeBack(this.#kept.lost)
    for (const id of await server.cases()) {
      if (this.#files.has(id)) continue
      this.#files.set(id, await CaseFile.open(this.me, id, server, this.#save))
    }
    for (const [id, file] of this.#files) {
      const { incomplete, refused } = await file.sync(server)
      if (incomplete || refused) this.#damaged.add(id)
      else this.#damaged.delete(id)
    }
    await this.#levelDevices()
  }

  // the code only lists the cases it still opens, so this can stop and start again anywhere
  async #takeBack(lost: Device) {
    const server = connect(this.#origin, lost)
    for (const id of await server.cases()) {
      const file = await CaseFile.open<Complaint>(lost, id, server)
      await file.recover(server, this.me.card, this.#kept.recovery!)
    }
    this.#kept = { ...this.#kept, lost: null }
    await this.#shelf.put('me', this.#kept)
  }

  // A device linked or removed in one case is linked or removed in all of them. That covers cases
  // written offline, and a removal that was cut off halfway.
  async #levelDevices() {
    const server = connect(this.#origin, this.me)
    const { mine, gone } = this.#ownDevices()
    for (const file of this.#owned()) {
      for (const [id, member] of mine) {
        if (gone.has(id)) await (file.members.has(id) && file.remove(server, id))
        else if (!file.everyone.has(id)) await file.add(server, member, id)
      }
    }
  }

  #owned = () =>
    [...this.#files.values()].filter(({ members }) => members.get(this.me.id)?.role === 'owner')

  #ownDevices() {
    const files = this.#owned()
    const mine = new Map(
      files.flatMap(({ everyone }) => [...everyone].filter(([, { role }]) => role === 'owner')),
    )
    const gone = new Set(
      [...mine.keys()].filter((id) =>
        files.some(({ everyone, members }) => everyone.has(id) && !members.has(id)),
      ),
    )
    return { mine, gone }
  }

  #recoveryCard() {
    const members = this.#owned().flatMap((file) => [...file.members.values()])
    return members.find(({ role }) => role === 'recovery')?.card ?? this.#kept.recovery
  }

  #nameOf = (id: string) =>
    [...this.#files.values()].map(({ doc }) => doc.names?.[id]).find((name) => name)

  async #add(files: File[], id: string, name: string, role: 'owner' | 'helper') {
    const server = connect(this.#origin, this.me)
    const card = await server.card(id)
    if (!card) throw new Refused('No device with this id has opened Redress yet. Check the id.')
    for (const file of files) {
      await file.edit((doc) => void (doc.names[id] = name))
      await file.add(server, { card, role }, id)
      await file.sync(server)
    }
    this.#changed()
  }
}
