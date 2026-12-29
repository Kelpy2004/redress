import { z } from 'zod'
import type { Server } from './case-file.ts'
import { type Card, card, type Device } from './device.ts'
import { signRequest } from './request.ts'
import { Refused, signed, type Signed } from './signed.ts'

const logs = z.object({ entries: z.array(signed), changes: z.array(signed) })
const caseIds = z.array(z.string())
const foundCard = z.object({ card: card.nullable() })

export interface Connection extends Server {
  cases(): Promise<string[]>
  // lets another device find this one's public keys by its id
  publish(): Promise<void>
  card(id: string): Promise<Card | null>
}

const maxBatch = 500_000

function* batches(changes: Signed[]) {
  let batch: Signed[] = []
  let size = 0
  for (const change of changes) {
    if (batch.length && size + change.text.length > maxBatch) {
      yield batch
      batch = []
      size = 0
    }
    batch.push(change)
    size += change.text.length
  }
  yield batch
}

export function connect(origin: string, device: Device): Connection {
  async function call(method: string, route: string, content?: unknown) {
    const path = `/api${route}`
    const body = content ? JSON.stringify(content) : ''
    const authorization = await signRequest(device, { origin, method, path, at: Date.now(), body })
    const response = await fetch(origin + path, {
      method,
      headers: { authorization, ...(body && { 'content-type': 'application/json' }) },
      ...(body && { body }),
      signal: AbortSignal.timeout(30_000),
    })
    if (response.ok || response.status === 409) return response
    const message = `The server answered ${response.status}: ${await response.text()}`
    throw response.status === 422 ? new Refused(message) : new Error(message)
  }

  return {
    async publish() {
      await call('PUT', '/card', device.card)
    },
    async card(id) {
      return foundCard.parse(await (await call('GET', `/cards/${id}`)).json()).card
    },
    async cases() {
      return caseIds.parse(await (await call('GET', '/cases')).json())
    },
    async pull(id, { entries, changes }) {
      const response = await call('GET', `/cases/${id}?entries=${entries}&changes=${changes}`)
      return logs.parse(await response.json())
    },
    async addEntry(id, entry) {
      return (await call('POST', `/cases/${id}/entries`, entry)).ok
    },
    async addChanges(id, changes) {
      for (const batch of batches(changes)) {
        if (!(await call('POST', `/cases/${id}/changes`, batch)).ok) return false
      }
      return true
    },
  }
}
