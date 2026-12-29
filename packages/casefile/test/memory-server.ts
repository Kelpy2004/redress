import { type Access, extend, followsHead } from '../src/access.ts'
import type { Server } from '../src/case-file.ts'
import { checkChange } from '../src/changes.ts'
import { hashOf, type Signed } from '../src/signed.ts'

interface Stored {
  access: Access
  entries: Signed[]
  changes: Map<string, Signed>
}

export class MemoryServer implements Server {
  cases = new Map<string, Stored>()

  async pull(caseId: string, after: { entries: number; changes: number }) {
    const { entries = [], changes = new Map() } = this.cases.get(caseId) ?? {}
    return {
      entries: entries.slice(after.entries),
      changes: [...changes.values()].slice(after.changes),
    }
  }

  async addEntry(caseId: string, entry: Signed) {
    const stored = this.cases.get(caseId)
    if (!followsHead(stored?.access ?? null, entry)) return false
    const access = await extend(stored?.access ?? null, entry)
    this.cases.set(caseId, {
      access,
      entries: [...(stored?.entries ?? []), entry],
      changes: stored?.changes ?? new Map(),
    })
    return true
  }

  async addChanges(caseId: string, changes: Signed[]) {
    const { access, changes: kept } = this.cases.get(caseId)!
    for (const change of changes) {
      const body = await checkChange(caseId, access, change)
      if (body.access !== access.head) return false
      kept.set(await hashOf(change.text), change)
    }
    return true
  }

  everything = () =>
    JSON.stringify([...this.cases].map(([id, c]) => [id, c.entries, [...c.changes]]))
}
