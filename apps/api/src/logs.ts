import { type Access, extend, followsHead } from '@redress/casefile/access'
import type { Cursor } from '@redress/casefile'
import { checkChange, Waiting } from '@redress/casefile/changes'
import { hashOf, Refused, type Signed } from '@redress/casefile/signed'
import type { Query } from './database.ts'

export async function casesOf(query: Query, device: string): Promise<string[]> {
  const rows = await query<{ id: string }>(
    'select case_id as id from members where device_id = $1 and removed_at is null',
    [device],
  )
  return rows.map(({ id }) => id)
}

// a case that isn't yours looks the same as one that doesn't exist
export async function pull(query: Query, id: string, after: Cursor) {
  const read = (table: 'entries' | 'changes') =>
    query<Signed>(
      `select text, signature from ${table} where case_id = $1 and position > $2 order by position`,
      [id, after[table]],
    )
  return { entries: await read('entries'), changes: await read('changes') }
}

// Locks the case, so entries and edits get their places one at a time. With an ordinary sequence, a
// later place can become visible first, and a device that syncs in between never sees the earlier one.
async function lockCase(query: Query, id: string) {
  const [found] = await query<{ change_count: number }>(
    'select change_count from cases where id = $1 for update',
    [id],
  )
  if (!found) return null
  let access: Access | null = null
  for (const entry of (await pull(query, id, { entries: 0, changes: found.change_count }))
    .entries) {
    access = await extend(access, entry)
  }
  return { access: access!, changeCount: found.change_count }
}

// both of these answer false when the access log has moved on and the device has to sync first
export async function addEntry(query: Query, device: string, id: string, entry: Signed) {
  const stored = await lockCase(query, id)
  if (!followsHead(stored?.access ?? null, entry)) return false
  const access = await extend(stored?.access ?? null, entry)
  const { body } = access.entries.at(-1)!
  if (body.by !== device) throw new Refused('Someone else signed this entry.')
  if (access.entries[0]!.hash !== id) throw new Refused('This entry belongs to another case.')

  const position = access.entries.length
  const addMembers = (ids: string[]) =>
    query('insert into members (case_id, device_id) select $1, unnest($2::text[])', [id, ids])
  if (!stored) {
    await query('insert into cases (id) values ($1)', [id])
    await addMembers([device])
  }
  const before = stored?.access.everyone ?? new Map([[device, null]])
  await query('insert into entries (case_id, position, text, signature) values ($1, $2, $3, $4)', [
    id,
    position,
    entry.text,
    entry.signature,
  ])
  await addMembers([...access.everyone.keys()].filter((member) => !before.has(member)))
  // last, because a device may be removing itself
  await query(
    'update members set removed_at = $2 where case_id = $1 and device_id = any($3::text[])',
    [id, position, body.remove],
  )
  return true
}

export async function addChanges(query: Query, device: string, id: string, changes: Signed[]) {
  const stored = await lockCase(query, id)
  if (!stored) throw new Refused('This device has no access to the case.')
  const { access, changeCount } = stored
  const hashes: string[] = []
  for (const change of changes) {
    const body = await checkChange(id, access, change).catch((err: Error) => {
      if (err instanceof Waiting) return null
      throw err
    })
    if (body?.access !== access.head) return false
    if (body.by !== device) throw new Refused('Someone else signed this edit.')
    hashes.push(await hashOf(change.text))
  }

  const known = await query<{ hash: string }>(
    'select hash from changes where case_id = $1 and hash = any($2::text[])',
    [id, hashes],
  )
  const seen = new Set(known.map(({ hash }) => hash))
  const fresh = changes
    .map((change, i) => ({ ...change, hash: hashes[i]! }))
    .filter(({ hash }) => !seen.has(hash) && seen.add(hash))
  await query(
    `insert into changes (case_id, position, hash, text, signature)
     select $1, $2 + place, hash, text, signature
     from unnest($3::text[], $4::text[], $5::text[]) with ordinality as t (hash, text, signature, place)`,
    [
      id,
      changeCount,
      fresh.map(({ hash }) => hash),
      fresh.map(({ text }) => text),
      fresh.map(({ signature }) => signature),
    ],
  )
  await query('update cases set change_count = change_count + $2 where id = $1', [id, fresh.length])
  return true
}
