import { packs } from '../src/packs.ts'
import { missingPhrases } from '../src/sources.ts'

async function check({ url, mentions }: { url: string; mentions: string[] }) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(20_000) })
    const type = response.headers.get('content-type') ?? ''
    if (response.status !== 200 || !type.includes('html'))
      return { result: 'unreadable', detail: `${response.status} ${type}` }
    const missing = missingPhrases(await response.text(), mentions)
    return missing.length
      ? { result: 'CHANGED', detail: `not on the page: ${missing.join(', ')}` }
      : { result: 'ok', detail: mentions.join(', ') }
  } catch (err) {
    return { result: 'unreadable', detail: (err as Error).message }
  }
}

const rows = await Promise.all(
  packs
    .flatMap((pack) => pack.routes)
    .map(async ({ id, source }) => ({ id, ...(await check(source)) })),
)
for (const { id, result, detail } of rows) console.info(result.padEnd(11), id.padEnd(32), detail)
if (rows.some((row) => row.result === 'CHANGED')) process.exitCode = 1
