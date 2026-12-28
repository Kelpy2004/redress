import { draftRule } from '../src/draft.ts'
import { grade, pastRoutes } from '../src/grade.ts'
import { askModel } from '../src/model.ts'
import { readPage } from '../src/sources.ts'

const totals = new Map<string, number>()
for (const route of pastRoutes) {
  let result: string
  let detail = route.rules === route.answer ? 'no change' : 'change'
  try {
    const drafted = await draftRule(route, await readPage(route.source.url), askModel)
    result = await grade(route, drafted)
    detail += `, ${drafted.tries} tries`
    if (drafted.problems.length) detail += `, ${drafted.problems.join(' ')}`
  } catch (err) {
    result = 'not tested'
    detail = (err as Error).message
  }
  totals.set(result, (totals.get(result) ?? 0) + 1)
  console.info(result.padEnd(19), route.id.padEnd(32), detail)
}
console.info([...totals].map(([result, count]) => `${count} ${result}`).join(', '))
if (totals.has('WRONG, MISSED')) process.exitCode = 1
