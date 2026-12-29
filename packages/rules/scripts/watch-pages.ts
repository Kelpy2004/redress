import { readFileSync, writeFileSync } from 'node:fs'
import { askModel } from '../src/model.ts'
import { packRoutes } from '../src/packs.ts'
import { readPage } from '../src/sources.ts'
import { watchRoute, withRules } from '../src/watch.ts'

// prints a report on every page that changed, and nothing when none did
const saved = new URL('../fingerprints.json', import.meta.url)
const fingerprints: Record<string, string> = JSON.parse(readFileSync(saved, 'utf8'))

for (const route of packRoutes) {
  const { id, name, source } = route
  let text: string
  try {
    text = await readPage(source.url)
  } catch (err) {
    console.error(id, 'not read:', (err as Error).message)
    continue
  }

  const known = fingerprints[id]?.split(' ')
  try {
    const { fingerprint, rules, report } = await watchRoute(route, text, known, askModel)
    fingerprints[id] = fingerprint.join(' ')
    if (rules) {
      const pack = new URL(`../packs/${id.slice(0, 2)}.yaml`, import.meta.url)
      writeFileSync(pack, withRules(readFileSync(pack, 'utf8'), id, rules))
    }
    if (report) console.info(report)
    console.error(id, report ? 'changed' : known ? 'same' : 'saved for the first time')
  } catch (err) {
    // the report is public and the service's own message might not be fit for that
    console.info(
      `# ${name} (${id})\n\nPage: ${source.url}\n\nThis page changed, but no draft could be made. The job log says why.\n`,
    )
    console.error(id, 'changed, not drafted:', (err as Error).message)
  }
}
writeFileSync(saved, `${JSON.stringify(fingerprints, null, 2)}\n`)
