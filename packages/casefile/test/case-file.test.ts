import * as A from '@automerge/automerge'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contentKeys } from '../src/access.ts'
import { CaseFile, type Saved } from '../src/case-file.ts'
import { checkChange, openChange, sealChange } from '../src/changes.ts'
import { type Device, deviceFromCode, newDevice, newRecoveryCode } from '../src/device.ts'
import { sign, type Signed } from '../src/signed.ts'
import { MemoryServer } from './memory-server.ts'

interface Complaint {
  company: string
  contacts: { on: string; note: string }[]
}
const notes = (file: CaseFile<Complaint>) => file.doc.contacts?.map(({ note }) => note)
const write = (file: CaseFile<Complaint>, note: string) =>
  file.edit((doc) => void doc.contacts.push({ on: '2026-04-08', note }))

let server: MemoryServer
let phone: Device
let code: string
let onPhone: CaseFile<Complaint>

beforeEach(async () => {
  server = new MemoryServer()
  phone = await newDevice()
  code = await newRecoveryCode()
  onPhone = await CaseFile.create<Complaint>(phone, (await deviceFromCode(code)).card)
  await onPhone.edit((doc) => {
    doc.company = 'Skylark Air'
    doc.contacts = []
  })
  await onPhone.sync(server)
})

async function join(by: CaseFile<Complaint>, role: 'owner' | 'helper') {
  const device = await newDevice()
  await by.add(server, { card: device.card, role }, device.id)
  const file = await CaseFile.open<Complaint>(device, by.id, server)
  return { device, file }
}

describe('two devices', () => {
  it('both keep what was written offline', async () => {
    const { file: onLaptop } = await join(onPhone, 'owner')
    await write(onPhone, 'called them')
    await write(onLaptop, 'sent an email')
    for (const file of [onPhone, onLaptop, onPhone]) await file.sync(server)
    expect(notes(onPhone)).toHaveLength(2)
    expect(notes(onPhone)?.toSorted()).toEqual(['called them', 'sent an email'])
    expect(onLaptop.doc).toEqual(onPhone.doc)
  })

  it('takes every edit once when two syncs start together', async () => {
    const { file: onLaptop } = await join(onPhone, 'owner')
    for (const note of ['a', 'b', 'c']) {
      await write(onPhone, note)
      await onPhone.sync(server)
      await Promise.all([onLaptop.sync(server), onLaptop.sync(server)])
    }
    expect(notes(onLaptop)).toEqual(['a', 'b', 'c'])
  })

  it('works from the first minute without a connection', async () => {
    const offline = await CaseFile.create<Complaint>(phone, (await deviceFromCode(code)).card)
    await offline.edit((doc) => void (doc.company = 'Written on a train'))
    await offline.sync(server)
    const elsewhere = await CaseFile.open<Complaint>(phone, offline.id, server)
    expect(elsewhere.doc.company).toBe('Written on a train')
  })

  it('needs the id shown on the new device, so the server cannot slip in its own keys', async () => {
    const [laptop, attacker] = [await newDevice(), await newDevice()]
    const swapped = { card: attacker.card, role: 'owner' as const }
    await expect(onPhone.add(server, swapped, laptop.id)).rejects.toThrow('id')
  })
})

it('leaves the server with nothing it can read', async () => {
  const { file } = await join(onPhone, 'helper')
  await write(file, 'account 4417 1234')
  await file.sync(server)
  const stored = server.everything()
  for (const text of ['Skylark', '4417', 'contacts', '2026-04-08']) {
    expect(stored).not.toContain(text)
    expect(stored).not.toContain(btoa(text).slice(0, -2))
  }
})

describe('taking access back', () => {
  it('stops at the moment of removal', async () => {
    const { device: aunt, file: onAunt } = await join(onPhone, 'helper')
    await write(onAunt, 'from aunt')
    await onAunt.sync(server)
    await onPhone.remove(server, aunt.id)
    await write(onPhone, 'after she left')
    await onPhone.sync(server)

    expect(notes(onPhone)).toEqual(['from aunt', 'after she left'])
    expect(await onAunt.sync(server)).toMatchObject({ removed: true })
    expect(notes(onAunt)).toEqual(['from aunt'])
    await expect(write(onAunt, 'still here?')).rejects.toThrow('no longer')
  })

  it('refuses edits the removed person never sent in time, on every device', async () => {
    const { file: onLaptop } = await join(onPhone, 'owner')
    const { device: aunt, file: onAunt } = await join(onPhone, 'helper')
    await onLaptop.sync(server)
    await write(onAunt, 'too late')
    // the laptop got it straight from a server that helps the aunt, the phone never saw it
    const late = await lastSent(onAunt)
    await onPhone.remove(server, aunt.id)
    server.cases.get(onPhone.id)!.changes.set('late', late)
    await onLaptop.sync(server)
    await onPhone.sync(server)
    expect(notes(onLaptop)).toEqual([])
    expect(onLaptop.doc).toEqual(onPhone.doc)
  })

  it('drops an edit again when it turns out its writer was removed before anyone built on it', async () => {
    const { file: onLaptop } = await join(onPhone, 'owner')
    const { device: aunt, file: onAunt } = await join(onPhone, 'helper')
    await write(onAunt, 'just before')
    await onAunt.sync(server)
    await onLaptop.sync(server)
    expect(notes(onLaptop)).toEqual(['just before'])
    // the phone removes her without having seen that edit
    const pull = server.pull.bind(server)
    server.pull = async (id, after) => ({ ...(await pull(id, after)), changes: [] })
    await onPhone.remove(server, aunt.id)
    server.pull = pull
    await onLaptop.sync(server)
    await onPhone.sync(server)
    expect(notes(onLaptop)).toEqual([])
    expect(onLaptop.doc).toEqual(onPhone.doc)
  })

  it('keeps such an edit when someone still in the case had built on it', async () => {
    const { file: onLaptop } = await join(onPhone, 'owner')
    const { device: aunt, file: onAunt } = await join(onPhone, 'helper')
    await write(onAunt, 'just before')
    await onAunt.sync(server)
    await onLaptop.sync(server)
    await write(onLaptop, 'reply to aunt')
    const pull = server.pull.bind(server)
    server.pull = async (id, after) => ({ ...(await pull(id, after)), changes: [] })
    await onPhone.remove(server, aunt.id)
    server.pull = pull
    await onLaptop.sync(server)
    await onPhone.sync(server)
    expect(notes(onPhone)).toEqual(['just before', 'reply to aunt'])
    expect(onLaptop.doc).toEqual(onPhone.doc)
  })

  it('locks edits written offline with the newest key before sending them', async () => {
    const { file: onLaptop } = await join(onPhone, 'owner')
    const { device: aunt } = await join(onPhone, 'helper')
    await onLaptop.sync(server)
    await write(onLaptop, 'offline')
    await onPhone.remove(server, aunt.id)
    await onLaptop.sync(server)
    const { access, changes } = server.cases.get(onPhone.id)!
    expect(JSON.parse([...changes.values()].at(-1)!.text).access).toBe(access.head)
  })
})

describe('losing every device', () => {
  it('gets the file back with the recovery code and replaces the code', async () => {
    await write(onPhone, 'before the phone was lost')
    await onPhone.sync(server)
    const [tablet, nextCode] = [await newDevice(), await newRecoveryCode()]
    const recovery = await CaseFile.open<Complaint>(await deviceFromCode(code), onPhone.id, server)
    await recovery.recover(server, tablet.card, (await deviceFromCode(nextCode)).card)

    const onTablet = await CaseFile.open<Complaint>(tablet, onPhone.id, server)
    expect(notes(onTablet)).toEqual(['before the phone was lost'])
    await write(onTablet, 'after')
    await onTablet.sync(server)
    expect(await onPhone.sync(server)).toMatchObject({ removed: true })
    const old = await CaseFile.open<Complaint>(await deviceFromCode(code), onPhone.id, server)
    expect(notes(old)).toEqual(['before the phone was lost'])
    const next = await CaseFile.open<Complaint>(await deviceFromCode(nextCode), onPhone.id, server)
    expect(notes(next)).toEqual(['before the phone was lost', 'after'])
  })
})

describe('when things break halfway', () => {
  it('loses nothing if the app closes before the edit is sent', async () => {
    const saved: Saved[] = []
    const device = await newDevice()
    await onPhone.add(server, { card: device.card, role: 'owner' }, device.id)
    const file = await CaseFile.open<Complaint>(device, onPhone.id, server, async (state) => {
      saved.push(structuredClone(state))
    })
    await write(file, 'then the battery died')
    const again = await CaseFile.load<Complaint>(device, onPhone.id, saved.at(-1)!)
    expect(notes(again)).toEqual(['then the battery died'])
    await again.sync(server)
    await onPhone.sync(server)
    expect(notes(onPhone)).toEqual(['then the battery died'])
  })

  it('never says an edit is saved before the edit it builds on', async () => {
    let saved!: Saved
    const file = await CaseFile.open<Complaint>(phone, onPhone.id, server, async (state) => {
      saved = structuredClone(state)
    })
    const encrypt = crypto.subtle.encrypt.bind(crypto.subtle)
    vi.spyOn(crypto.subtle, 'encrypt').mockImplementationOnce(async (...args) => {
      await new Promise((resolve) => setTimeout(resolve, 50))
      return encrypt(...args)
    })
    const slow = write(file, 'first')
    await write(file, 'second')
    const again = await CaseFile.load<Complaint>(phone, onPhone.id, saved)
    expect(notes(again)).toEqual(['first', 'second'])
    await slow
  })

  it('saves again after the disk was full once', async () => {
    let saved!: Saved
    let full = false
    const file = await CaseFile.open<Complaint>(phone, onPhone.id, server, async (state) => {
      if (full) throw new Error('disk full')
      saved = structuredClone(state)
    })
    full = true
    await expect(write(file, 'first')).rejects.toThrow('disk full')
    full = false
    await write(file, 'second')
    const again = await CaseFile.load<Complaint>(phone, onPhone.id, saved)
    expect(notes(again)).toEqual(['first', 'second'])
  })

  it('does not write an edit twice when the answer from the server gets lost', async () => {
    const addChanges = server.addChanges.bind(server)
    server.addChanges = async (id, changes) => {
      await addChanges(id, changes)
      throw new Error('connection lost')
    }
    await write(onPhone, 'once')
    await expect(onPhone.sync(server)).rejects.toThrow('connection lost')
    server.addChanges = addChanges
    const before = server.cases.get(onPhone.id)!.changes.size
    await onPhone.sync(server)
    expect(server.cases.get(onPhone.id)!.changes.size).toBe(before)
    expect(notes(onPhone)).toEqual(['once'])
  })

  it('sends an edit again if the server lost it after saying it was safe', async () => {
    await write(onPhone, 'keep me')
    const addChanges = server.addChanges.bind(server)
    server.addChanges = async () => true
    await onPhone.sync(server)
    expect(onPhone.unsent).toBe(1)
    server.addChanges = addChanges
    await onPhone.sync(server)
    expect(onPhone.unsent).toBe(0)
    expect(server.cases.get(onPhone.id)!.changes.size).toBe(2)
  })
})

describe('a hostile server', () => {
  const changesOf = (file: CaseFile<Complaint>) => server.cases.get(file.id)!.changes

  it('is noticed when it changes one byte', async () => {
    const { file } = await join(onPhone, 'owner')
    await write(onPhone, 'real')
    await onPhone.sync(server)
    const [id, change] = [...changesOf(onPhone)].at(-1)!
    changesOf(onPhone).set(id, {
      ...change,
      text: change.text.replace('"sealed":"', '"sealed":"AA'),
    })
    expect(await file.sync(server)).toMatchObject({ refused: 1 })
    expect(notes(file)).toEqual([])
  })

  it('is noticed when it holds an edit back that a later one builds on', async () => {
    const { file } = await join(onPhone, 'owner')
    await write(onPhone, 'first')
    await onPhone.sync(server)
    const [held] = [...changesOf(onPhone)].at(-1)!
    await write(onPhone, 'second')
    await onPhone.sync(server)
    changesOf(onPhone).delete(held)
    expect(await file.sync(server)).toMatchObject({ incomplete: true })
    expect(notes(file)).toEqual([])
  })

  it('is noticed when it hides that access changed', async () => {
    const { file } = await join(onPhone, 'owner')
    const { device: aunt } = await join(onPhone, 'helper')
    await onPhone.remove(server, aunt.id)
    await write(onPhone, 'after')
    await onPhone.sync(server)
    const pull = server.pull.bind(server)
    server.pull = async (id, after) => ({ ...(await pull(id, after)), entries: [] })
    expect(await file.sync(server)).toMatchObject({ incomplete: true })
  })

  it('cannot hand over a different case', async () => {
    const other = await CaseFile.create<Complaint>(phone, (await deviceFromCode(code)).card)
    await other.sync(server)
    server.cases.set(onPhone.id, server.cases.get(other.id)!)
    await expect(CaseFile.open(phone, onPhone.id, server)).rejects.toThrow('another case')
  })

  it('cannot move an edit into another case', async () => {
    const other = await CaseFile.create<Complaint>(phone, (await deviceFromCode(code)).card)
    await other.edit((doc) => void (doc.company = 'Another company'))
    await other.sync(server)
    changesOf(onPhone).set('moved', [...changesOf(other).values()][0]!)
    const { file } = await join(onPhone, 'owner')
    expect(file.doc.company).toBe('Skylark Air')
    expect(await file.sync(server)).toMatchObject({ refused: 1 })
  })
})

describe('a hostile helper', () => {
  it("cannot write under someone else's name", async () => {
    const { device: aunt } = await join(onPhone, 'helper')
    await write(onPhone, 'mine')
    await onPhone.sync(server)
    const last = [...server.cases.get(onPhone.id)!.changes.values()].at(-1)!
    const stolen = await sign({ ...JSON.parse(last.text), by: aunt.id }, aunt.signing)
    server.cases.get(onPhone.id)!.changes.set('stolen', stolen)
    expect(await onPhone.sync(server)).toMatchObject({ refused: 1 })
    expect(notes(onPhone)).toEqual(['mine'])
  })

  it('cannot stop the others by sending two edits with the same number', async () => {
    const { file: onLaptop } = await join(onPhone, 'owner')
    const { device: aunt } = await join(onPhone, 'helper')
    const { access, changes } = server.cases.get(onPhone.id)!
    const keys = await contentKeys(access, aunt)
    const sent = [...changes.values()]
    const forge = async (note: string, name = aunt.id) => {
      const opened = sent.map((change) => openChange(onPhone.id, access, keys, change))
      const [start] = A.applyChanges(
        A.init<Complaint>({ actor: `${name}${'00'.repeat(8)}` }),
        (await Promise.all(opened)).map(({ bytes }) => bytes),
      )
      const doc = A.change(start, (d) => void d.contacts.push({ on: '2026-04-08', note }))
      const bytes = new Uint8Array(A.getLastLocalChange(doc)!)
      return sealChange(onPhone.id, access, aunt, keys, bytes)
    }
    changes.set('a', await forge('one story'))
    await onLaptop.sync(server)
    changes.set('b', await forge('another story'))
    await onLaptop.sync(server)
    // the phone gets them the other way round
    const pull = server.pull.bind(server)
    server.pull = async (id, after) => {
      const { entries, changes } = await pull(id, after)
      return { entries, changes: changes.toReversed() }
    }
    await onPhone.sync(server)
    server.pull = pull
    expect(notes(onPhone)).toHaveLength(1)
    expect(onLaptop.doc).toEqual(onPhone.doc)
    await write(onPhone, 'still works')
    await onPhone.sync(server)
    await onLaptop.sync(server)
    expect(notes(onLaptop)).toContain('still works')

    changes.set('c', await forge('signed by aunt, named after the phone', phone.id))
    expect(await onPhone.sync(server)).toMatchObject({ refused: 1 })
  })

  it('cannot claim the newest key after being removed', async () => {
    const { device: aunt } = await join(onPhone, 'helper')
    await onPhone.remove(server, aunt.id)
    const { access } = server.cases.get(onPhone.id)!
    const keys = new Map([[access.head, crypto.getRandomValues(new Uint8Array(32))]])
    const edit = await sealChange(onPhone.id, access, aunt, keys, new Uint8Array(1))
    await expect(checkChange(onPhone.id, access, edit)).rejects.toThrow('no access')
  })
})

// what a device would send next, without sending it
async function lastSent(file: CaseFile<Complaint>): Promise<Signed> {
  let sent!: Signed
  const quiet = new MemoryServer()
  quiet.pull = async () => ({ entries: [], changes: [] })
  quiet.addChanges = async (_, changes) => {
    sent = changes.at(-1)!
    return true
  }
  await file.sync(quiet)
  return sent
}
