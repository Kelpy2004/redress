import { draftRule } from '../src/draft.ts'
import { askModel } from '../src/model.ts'
import { packRoutes } from '../src/packs.ts'
import { reportOn } from '../src/report.ts'
import { readPage } from '../src/sources.ts'

const route = packRoutes.find(({ id }) => id === process.argv[2])
if (!route) throw new Error(`Name one of: ${packRoutes.map(({ id }) => id).join(', ')}`)

const text = await readPage(route.source.url)
const result = await draftRule(route, text, askModel)
console.info(await reportOn(route, result))
if (result.problems.length) process.exitCode = 1
