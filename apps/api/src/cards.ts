import type { Card } from '@redress/casefile/device'
import type { Query } from './database.ts'

// the id is a hash of the keys, so there is never anything to update
export const addCard = (query: Query, id: string, { signing, sealing }: Card) =>
  query(
    'insert into cards (device_id, signing, sealing) values ($1, $2, $3) on conflict do nothing',
    [id, signing, sealing],
  )

export async function cardOf(query: Query, id: string): Promise<Card | null> {
  const [found] = await query<Card>('select signing, sealing from cards where device_id = $1', [id])
  return found ?? null
}
