import { packs } from '../src/packs.ts'
import { missingPhrases, readPage } from '../src/sources.ts'

async function check({ url, mentions }: { url: string; mentions: string[] }) {
  try {
    const missing = missingPhrases(await readPage(url), mentions)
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
