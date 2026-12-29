import { describe, expect, it } from 'vitest'
import { type Access, contentKeys, extend, type Member, writeEntry } from '../src/access.ts'
import { type Device, newDevice } from '../src/device.ts'
import { sign, type Signed } from '../src/signed.ts'

const owner = ({ card }: Device): Member => ({ card, role: 'owner' })
const helper = ({ card }: Device): Member => ({ card, role: 'helper' })

const [phone, laptop, aunt, stranger] = (await Promise.all([1, 2, 3, 4].map(newDevice))) as [
  Device,
  Device,
  Device,
  Device,
]

async function step(
  access: Access | null,
  by: Device,
  plan: { add?: Member[]; remove?: string[] },
): Promise<Access> {
  return extend(access, await writeEntry(access, by, { add: [], remove: [], heads: [], ...plan }))
}
const start = await step(null, phone, { add: [owner(phone)] })
const both = await step(start, phone, { add: [owner(laptop)] })
const shared = await step(both, laptop, { add: [helper(aunt)] })

const rewrite = async (by: Device, signed: Signed, change: object) =>
  sign({ ...JSON.parse(signed.text), ...change }, by.signing)

describe('who has access', () => {
  it('follows the log', async () => {
    expect([...shared.members.keys()]).toEqual([phone.id, laptop.id, aunt.id])
    const after = await step(shared, phone, { remove: [aunt.id] })
    expect([...after.members.keys()]).toEqual([phone.id, laptop.id])
    expect(after.everyone.has(aunt.id)).toBe(true)
  })

  it('lets only owners change it', async () => {
    const asAunt = writeEntry(shared, aunt, { add: [helper(stranger)], remove: [], heads: [] })
    await expect(asAunt).rejects.toThrow('may not')
    const { text } = await writeEntry(shared, phone, { add: [], remove: [laptop.id], heads: [] })
    const forged = await sign({ ...JSON.parse(text), by: aunt.id }, aunt.signing)
    await expect(extend(shared, forged)).rejects.toThrow('may not')
    await expect(step(shared, aunt, { remove: [phone.id] })).rejects.toThrow('may not')
    await expect(step(shared, stranger, { add: [owner(stranger)] })).rejects.toThrow('may not')
    const without = await step(shared, phone, { remove: [laptop.id] })
    await expect(step(without, laptop, { remove: [aunt.id] })).rejects.toThrow('may not')
  })

  it('never leaves a case without an owner', async () => {
    await expect(step(shared, phone, { remove: [phone.id, laptop.id] })).rejects.toThrow('owner')
  })

  it('does not let a removed device back in under the same keys', async () => {
    const without = await step(shared, phone, { remove: [aunt.id] })
    await expect(step(without, phone, { add: [helper(aunt)] })).rejects.toThrow('already')
  })
})

describe('a server that changes the log', () => {
  const plan = { add: [helper(stranger)], remove: [], heads: [] }

  it('cannot sign as an owner', async () => {
    const entry = await writeEntry(shared, phone, plan)
    const forged = await rewrite(stranger, entry, {})
    await expect(extend(shared, forged)).rejects.toThrow('signature')
  })

  it('cannot leave out an entry or change the order', async () => {
    const entry = await writeEntry(shared, phone, plan)
    await expect(extend(both, entry)).rejects.toThrow('follow')
    await expect(extend(null, entry)).rejects.toThrow('follow')
  })

  it('cannot use an entry from another case', async () => {
    const elsewhere = await step(null, phone, { add: [owner(phone)] })
    const entry = await writeEntry(elsewhere, phone, plan)
    await expect(extend(start, entry)).rejects.toThrow('follow')
  })
})

describe('keys', () => {
  it('gives a new device the older keys too', async () => {
    const [first, last] = [await contentKeys(shared, phone), await contentKeys(shared, aunt)]
    expect(last.size).toBe(3)
    expect(last).toEqual(first)
    expect(new Set([...last.values()].map((key) => key.toHex())).size).toBe(3)
  })

  it('gives a removed device nothing from after it left', async () => {
    const after = await step(shared, phone, { remove: [aunt.id] })
    expect((await contentKeys(after, phone)).size).toBe(4)
    const left = await contentKeys(after, aunt)
    expect(left.size).toBe(3)
    expect(left.has(after.head)).toBe(false)
  })

  it('gives a stranger nothing', async () => {
    expect((await contentKeys(shared, stranger)).size).toBe(0)
  })

  it('has to be locked for exactly the people who have access', async () => {
    const entry = await writeEntry(shared, phone, { add: [], remove: [aunt.id], heads: [] })
    const { keys } = JSON.parse(entry.text)
    const extra = await rewrite(phone, entry, { keys: { ...keys, [aunt.id]: keys[phone.id] } })
    await expect(extend(shared, extra)).rejects.toThrow('locked')
    const missing = await rewrite(phone, entry, { keys: { [phone.id]: keys[phone.id] } })
    await expect(extend(shared, missing)).rejects.toThrow('locked')
  })

  it('has to come with the one before it, or a new device could not read older edits', async () => {
    const entry = await writeEntry(shared, phone, { add: [], remove: [aunt.id], heads: [] })
    const without = await rewrite(phone, entry, { earlier: null })
    await expect(extend(shared, without)).rejects.toThrow('older key')
  })
})
