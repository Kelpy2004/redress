import { deviceFromCode, newRecoveryCode } from '@redress/casefile/device'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { startApi } from '../../api/test/start.ts'
import type { Complaint } from '../src/complaint.ts'
import { Desk, type Shelf } from '../src/desk.ts'

class MemoryShelf implements Shelf {
  kept = new Map<string, unknown>()
  async all() {
    return [...structuredClone(this.kept)]
  }
  async put(key: string, value: unknown) {
    this.kept.set(key, structuredClone(value))
  }
  async clear() {
    this.kept.clear()
  }
}

const complaint = (title: string): Complaint => ({
  title,
  company: 'Skylark Air',
  country: 'ES',
  companyCountry: 'ES',
  sector: 'airline',
  currency: 'EUR',
  contacts: [],
  names: {},
})
const titles = (desk: Desk) => desk.cases.map(({ doc }) => doc.title).toSorted()

let api: Awaited<ReturnType<typeof startApi>>
beforeAll(async () => {
  api = await startApi()
})
afterAll(() => api.stop())
afterEach(() => vi.restoreAllMocks())

let shelf: MemoryShelf
let code: string
let phone: Desk
beforeEach(async () => {
  shelf = new MemoryShelf()
  code = await newRecoveryCode()
  phone = await Desk.start(shelf, api.origin, (await deviceFromCode(code)).card)
  await phone.addCase(complaint('Late flight'))
  await phone.sync()
})

async function link(name = 'Laptop') {
  const laptop = await Desk.start(new MemoryShelf(), api.origin, null)
  await laptop.sync()
  await phone.link(laptop.me.id, name)
  await laptop.sync()
  return laptop
}

const loseConnection = () =>
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('fetch failed'))

// the first change of access gets through, then the connection drops
function loseConnectionHalfway() {
  const real = globalThis.fetch
  let changes = 0
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    if (String(url).endsWith('/entries') && ++changes > 1) throw new TypeError('fetch failed')
    return real(url, init)
  })
}

describe('one device', () => {
  it('starts empty, and is not there before it has been set up', async () => {
    expect(await Desk.open(new MemoryShelf(), api.origin)).toBeNull()
  })

  it('keeps a case written without a connection and sends it later', async () => {
    const offline = loseConnection()
    const id = await phone.addCase(complaint('Written on a train'))
    await phone.sync()
    expect(phone.status).toBe('offline')
    expect(phone.unsent).toBe(1)

    const again = (await Desk.open(shelf, api.origin))!
    expect(titles(again)).toEqual(['Late flight', 'Written on a train'])
    offline.mockRestore()
    await again.sync()
    expect(again.status).toBe('synced')
    expect(again.unsent).toBe(0)
    const stored = await api.query(`select 1 from changes where case_id = '${id}'`)
    expect(stored).toHaveLength(1)
  })

  it('leaves out a case until its first edit has arrived', async () => {
    const real = globalThis.fetch
    const halfway = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      if (String(url).endsWith('/changes')) throw new TypeError('fetch failed')
      return real(url, init)
    })
    await phone.addCase(complaint('Sent halfway'))
    await phone.sync()
    halfway.mockRestore()

    const tablet = await Desk.restore(new MemoryShelf(), api.origin, code, await newRecoveryCode())
    expect(titles(tablet)).toEqual(['Late flight'])
  })

  it('tells the screen when something changes, until it stops listening', async () => {
    const heard = vi.fn<() => void>()
    const stop = phone.subscribe(heard)
    const { id } = phone.cases[0]!
    const before = phone.version
    await phone.change(id, (doc) => void (doc.company = 'Skylark'))
    expect(heard).toHaveBeenCalled()
    expect(phone.version).toBeGreaterThan(before)
    stop()
    heard.mockClear()
    await phone.change(id, (doc) => void (doc.company = 'Skylark Air'))
    expect(heard).not.toHaveBeenCalled()
  })
})

describe('starting over', () => {
  it('leaves nothing on the device', async () => {
    await phone.erase()
    expect(shelf.kept.size).toBe(0)
    expect(await Desk.open(shelf, api.origin)).toBeNull()
  })

  it('does not trip over what an earlier start left behind', async () => {
    await Desk.start(shelf, api.origin, null)
    expect((await Desk.open(shelf, api.origin))!.cases).toEqual([])
  })
})

describe('a second device', () => {
  it('gets every case, and the ones added later without linking it again', async () => {
    const laptop = await link()
    expect(titles(laptop)).toEqual(['Late flight'])
    await phone.addCase(complaint('Lost bag'))
    await phone.sync()
    await laptop.sync()
    expect(titles(laptop)).toEqual(['Late flight', 'Lost bag'])
    await laptop.addCase(complaint('From the laptop'))
    await laptop.sync()
    await phone.sync()
    expect(titles(phone)).toEqual(['From the laptop', 'Late flight', 'Lost bag'])
    expect(phone.devices).toEqual([
      { id: phone.me.id, name: undefined },
      { id: laptop.me.id, name: 'Laptop' },
    ])
  })

  it('cannot be linked by an id nobody has shown', async () => {
    await expect(phone.link('0'.repeat(32), 'Laptop')).rejects.toThrow('No device')
  })

  it('loses every case when it is unlinked, also where that was cut off halfway', async () => {
    await phone.addCase(complaint('Lost bag'))
    await phone.sync()
    const laptop = await link()
    const fetching = loseConnectionHalfway()
    await expect(phone.unlink(laptop.me.id)).rejects.toThrow('fetch failed')
    fetching.mockRestore()

    await phone.sync()
    await laptop.sync()
    expect(laptop.cases.map(({ removed }) => removed)).toEqual([true, true])
    await phone.addCase(complaint('Not for the laptop'))
    await phone.sync()
    await laptop.sync()
    expect(laptop.cases).toHaveLength(2)
    expect(phone.devices).toEqual([{ id: phone.me.id, name: undefined }])
  })
})

describe('a helper', () => {
  it('sees the one case shared with them and nothing else, both ways', async () => {
    await phone.addCase(complaint('Private'))
    await phone.sync()
    const aunt = await Desk.start(
      new MemoryShelf(),
      api.origin,
      (await deviceFromCode(await newRecoveryCode())).card,
    )
    await aunt.sync()
    const { id } = phone.cases.find(({ doc }) => doc.title === 'Late flight')!
    await phone.share(id, aunt.me.id, 'Aunt Mary')
    await aunt.sync()
    await aunt.addCase(complaint("Aunt's own"))
    await aunt.sync()
    await phone.sync()
    expect(titles(aunt)).toEqual(["Aunt's own", 'Late flight'])
    expect(titles(phone)).toEqual(['Late flight', 'Private'])
    expect(phone.helpers(id)).toEqual([{ id: aunt.me.id, name: 'Aunt Mary' }])
    expect(aunt.devices.map((device) => device.id)).toEqual([aunt.me.id])

    await phone.stopSharing(id, aunt.me.id)
    await aunt.sync()
    expect(aunt.cases.find((file) => file.id === id)?.removed).toBe(true)
  })
})

describe('the recovery code', () => {
  it('brings every case to a new device, locks out the lost one and is used up', async () => {
    await phone.addCase(complaint('Lost bag'))
    await phone.sync()
    const nextCode = await newRecoveryCode()
    const tablet = await Desk.restore(new MemoryShelf(), api.origin, code, nextCode)
    expect(titles(tablet)).toEqual(['Late flight', 'Lost bag'])
    await phone.sync()
    expect(phone.cases.every(({ removed }) => removed)).toBe(true)

    const again = Desk.restore(new MemoryShelf(), api.origin, code, await newRecoveryCode())
    await expect(again).rejects.toThrow('opens no cases')
    const last = await newRecoveryCode()
    const third = await Desk.restore(new MemoryShelf(), api.origin, nextCode, last)
    expect(titles(third)).toEqual(['Late flight', 'Lost bag'])
  })

  it('finishes the job after the connection dropped halfway, also after a restart', async () => {
    await phone.addCase(complaint('Lost bag'))
    await phone.sync()
    const kept = new MemoryShelf()
    const fetching = loseConnectionHalfway()
    const cutOff = await Desk.restore(kept, api.origin, code, await newRecoveryCode())
    expect(cutOff.status).toBe('offline')
    fetching.mockRestore()

    const tablet = (await Desk.open(kept, api.origin))!
    await tablet.sync()
    expect(titles(tablet)).toEqual(['Late flight', 'Lost bag'])
    // the used code isn't needed any more
    expect(kept.kept.get('me')).toMatchObject({ lost: null })
  })

  it('protects new cases on a linked device too', async () => {
    const laptop = await link()
    await laptop.addCase(complaint('From the laptop'))
    await laptop.sync()
    const tablet = await Desk.restore(new MemoryShelf(), api.origin, code, await newRecoveryCode())
    expect(titles(tablet)).toEqual(['From the laptop', 'Late flight'])
  })

  it('leaves nothing behind when it is mistyped', async () => {
    const empty = new MemoryShelf()
    const typo = code.replace(/.$/, (last) => (last === 'A' ? 'B' : 'A'))
    await expect(Desk.restore(empty, api.origin, typo, code)).rejects.toThrow('typing mistake')
    expect(empty.kept.size).toBe(0)
  })
})
