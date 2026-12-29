import { z } from 'zod'
import { card, type Device, idOf } from './device.ts'
import { decrypt, encrypt, encrypted, lockedFor, lockFor, unlock } from './lock.ts'
import { hashOf, Refused, sign, type Signed, verify } from './signed.ts'

const member = z.strictObject({ card, role: z.enum(['owner', 'helper', 'recovery']) })
export type Member = z.infer<typeof member>

const entryBody = z.strictObject({
  type: z.literal('access'),
  previous: z.string().nullable(),
  by: z.string(),
  add: z.array(member),
  remove: z.array(z.string()),
  // the newest edits the signer had, which settles what a removed device still got in
  heads: z.array(z.string()),
  // every entry starts a new key, locked for each device that has access from here on
  keys: z.record(z.string(), lockedFor),
  // the key before it, so a new device can read what was written earlier
  earlier: encrypted.nullable(),
})
type EntryBody = z.infer<typeof entryBody>
type Plan = Pick<EntryBody, 'add' | 'remove' | 'heads'>

export interface Access {
  head: string
  members: Map<string, Member>
  everyone: Map<string, Member>
  entries: { hash: string; body: EntryBody }[]
}

// a refusal from Zod is for whoever sent this, so it's treated like any other broken rule
function read(entry: Signed): EntryBody {
  try {
    return entryBody.parse(JSON.parse(entry.text))
  } catch {
    throw new Refused('This is not an access entry.')
  }
}
export const followsHead = (access: Access | null, entry: Signed) =>
  read(entry).previous === (access?.head ?? null)

async function membersAfter(access: Access | null, { add, remove }: Omit<Plan, 'heads'>) {
  const members = new Map(access?.members)
  const everyone = new Map(access?.everyone)
  for (const added of add) {
    const id = await idOf(added.card)
    if (everyone.has(id)) throw new Refused('This device was already in the case.')
    members.set(id, added)
    everyone.set(id, added)
  }
  for (const id of remove) {
    if (!members.delete(id)) throw new Refused('This device is not in the case.')
  }
  if (![...members.values()].some(({ role }) => role === 'owner')) {
    throw new Refused('A case needs an owner.')
  }
  return { members, everyone }
}

function mustBeOwner(access: Access, id: string) {
  const role = access.members.get(id)?.role
  if (!role || role === 'helper') {
    throw new Refused('This device may not change who has access.')
  }
}

export async function extend(access: Access | null, entry: Signed): Promise<Access> {
  const body = read(entry)
  if (!followsHead(access, entry)) throw new Refused('This entry does not follow the last one.')
  const { members, everyone } = await membersAfter(access, body)

  if (access) mustBeOwner(access, body.by)
  const signer = (access?.members ?? members).get(body.by)
  if (!signer || !(await verify(entry, signer.card.signing))) {
    throw new Refused('The signature is wrong.')
  }

  const locked = Object.keys(body.keys)
  if (locked.length !== members.size || !locked.every((id) => members.has(id))) {
    throw new Refused('The key is not locked for the right devices.')
  }
  if (access && !body.earlier) throw new Refused('The older key is missing.')
  const hash = await hashOf(entry.text)
  return {
    head: hash,
    members,
    everyone,
    entries: [...(access?.entries ?? []), { hash, body }],
  }
}

const aboutKey = (previous: string | null, id: string) => JSON.stringify(['key', previous, id])
const aboutEarlier = (previous: string | null) => JSON.stringify(['earlier key', previous])

export async function writeEntry(access: Access | null, by: Device, plan: Plan): Promise<Signed> {
  if (access) mustBeOwner(access, by.id)
  const { members } = await membersAfter(access, plan)
  const previous = access?.head ?? null
  const key = crypto.getRandomValues(new Uint8Array(32))
  const keys: EntryBody['keys'] = {}
  for (const [id, { card }] of members) {
    keys[id] = await lockFor(card.sealing, aboutKey(previous, id), key)
  }
  const last = access && (await contentKeys(access, by)).get(access.head)
  const earlier = last ? await encrypt(key, aboutEarlier(previous), last) : null
  const body: EntryBody = { type: 'access', previous, by: by.id, ...plan, keys, earlier }
  return sign(body, by.signing)
}

// every key this device can get to, by the entry that started it
export async function contentKeys(access: Access, { id, sealing }: Device) {
  const keys = new Map<string, Uint8Array<ArrayBuffer>>()
  const last = access.entries.findLastIndex(({ body }) => id in body.keys)
  if (last < 0) return keys
  const { previous, keys: locked } = access.entries[last]!.body
  let key = await unlock(sealing, aboutKey(previous, id), locked[id]!)
  for (const { hash, body } of access.entries.slice(0, last + 1).reverse()) {
    keys.set(hash, key)
    if (body.earlier) key = await decrypt(key, aboutEarlier(body.previous), body.earlier)
  }
  return keys
}
