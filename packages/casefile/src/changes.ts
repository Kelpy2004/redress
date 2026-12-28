import { decodeChange } from '@automerge/automerge'
import { z } from 'zod'
import type { Access } from './access.ts'
import type { Device } from './device.ts'
import { decrypt, encrypt, encrypted } from './lock.ts'
import { Refused, sign, type Signed, verify } from './signed.ts'

const changeBody = z.strictObject({
  type: z.literal('change'),
  case: z.string(),
  // the access entry whose key this is encrypted with
  access: z.string(),
  by: z.string(),
  ...encrypted.shape,
})
type ChangeBody = z.infer<typeof changeBody>
type Keys = Map<string, Uint8Array<ArrayBuffer>>

export interface Change {
  hash: string
  actor: string
  seq: number
  startOp: number
  deps: string[]
  by: string
  bytes: Uint8Array<ArrayBuffer>
}

// sealed under an access entry this device hasn't been shown, or has no key for
export class Waiting extends Error {}

const about = ({ case: id, access, by }: Pick<ChangeBody, 'case' | 'access' | 'by'>) =>
  JSON.stringify(['change', id, access, by])

export async function sealChange(
  caseId: string,
  access: Access,
  { id, signing }: Device,
  keys: Keys,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<Signed> {
  const start = { type: 'change', case: caseId, access: access.head, by: id } as const
  const body: ChangeBody = {
    ...start,
    ...(await encrypt(keys.get(access.head)!, about(start), bytes)),
  }
  return sign(body, signing)
}

// everything that can be checked without a key, so the server checks this too
export async function checkChange(
  caseId: string,
  access: Access,
  change: Signed,
): Promise<ChangeBody> {
  let body: ChangeBody
  try {
    body = changeBody.parse(JSON.parse(change.text))
  } catch {
    throw new Refused('This is not an edit.')
  }
  if (body.case !== caseId) throw new Refused('This edit belongs to another case.')
  const entry = access.entries.find(({ hash }) => hash === body.access)
  if (!entry) throw new Waiting()
  const author = access.everyone.get(body.by)
  if (!author || !Object.hasOwn(entry.body.keys, body.by)) {
    throw new Refused('Its writer had no access at that point.')
  }
  if (!(await verify(change, author.card.signing))) throw new Refused('The signature is wrong.')
  return body
}

export async function openChange(
  caseId: string,
  access: Access,
  keys: Keys,
  change: Signed,
): Promise<Change> {
  const body = await checkChange(caseId, access, change)
  const key = keys.get(body.access)
  if (!key) throw new Waiting()
  try {
    return decode(await decrypt(key, about(body), body), body.by)
  } catch {
    throw new Refused('What is inside is not a proper edit.')
  }
}

export function decode(bytes: Uint8Array<ArrayBuffer>, by: string): Change {
  const { hash, actor, seq, startOp, deps, ops } = decodeChange(bytes)
  if (!actor.startsWith(by)) throw new Refused("It is written under someone else's name.")
  // accepted() relies on startOp growing with every edit
  if (!ops.length) throw new Refused('It is empty.')
  return { hash, actor, seq, startOp, deps, by, bytes }
}

// Which edits count, worked out from nothing but the two logs, so every device gets the same answer.
export function accepted(changes: Map<string, Change>, access: Access) {
  // an edit by a removed device counts if the others had it by then, or built on it
  const removals = access.entries.flatMap(({ body }) => body.heads)
  const current = [...changes.values()].filter(({ by }) => access.members.has(by))
  const wanted = new Set<string>()
  const toVisit = [...removals, ...current.map(({ hash }) => hash)]
  let incomplete = false
  while (toVisit.length) {
    const hash = toVisit.pop()!
    if (wanted.has(hash)) continue
    const change = changes.get(hash)
    if (!change) {
      incomplete = true
      continue
    }
    wanted.add(hash)
    toVisit.push(...change.deps)
  }

  // Automerge stops on two edits with the same number from one device, so only the first one counts
  const inOrder = [...wanted]
    .map((hash) => changes.get(hash)!)
    .sort((a, b) => a.startOp - b.startOp || (a.hash < b.hash ? -1 : 1))
  const taken = new Map<string, Change>()
  const lastSeq = new Map<string, number>()
  for (const change of inOrder) {
    const isNext = change.seq === (lastSeq.get(change.actor) ?? 0) + 1
    if (!isNext || !change.deps.every((hash) => taken.has(hash))) continue
    taken.set(change.hash, change)
    lastSeq.set(change.actor, change.seq)
  }
  return { taken, incomplete }
}
