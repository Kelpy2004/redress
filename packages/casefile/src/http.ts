import { z } from 'zod'
import type { Server } from './case-file.ts'
import type { Device } from './device.ts'
import { signRequest } from './request.ts'
import { Refused, signed, type Signed } from './signed.ts'

const logs = z.object({ entries: z.array(signed), changes: z.array(signed) })
const caseIds = z.array(z.string())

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

export function connect(origin: string, device: Device): Server & { cases(): Promise<string[]> } {
  async function call(method: string, path: string, content?: unknown) {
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
