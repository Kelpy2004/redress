import { readFileSync } from 'node:fs'
import { parse } from 'yaml'
import { z } from 'zod'
import { type DraftResult, versionsAfter } from './draft.ts'
import { packRoutes, rule, type Rule } from './packs.ts'
import { sameRule } from './prover.ts'

const past = z
  .record(
    z.string(),
    z.strictObject({ mentions: z.array(z.string()), rules: z.array(rule).min(1) }),
  )
  .parse(parse(readFileSync(new URL('./past-rules.yaml', import.meta.url), 'utf8')))

// what the model gets, and in "answer" the rules it should end up with
export const pastRoutes = packRoutes.map((route) => {
  const { mentions = route.source.mentions, rules = route.rules } = past[route.id] ?? {}
  return { ...route, source: { ...route.source, mentions }, rules, answer: route.rules }
})

async function sameVersions(a: Rule[], b: Rule[], holidays: string[]) {
  if (a.length !== b.length) return false
  for (const [i, version] of a.entries()) {
    if (version.complaintsFrom !== b[i]!.complaintsFrom) return false
    if (!(await sameRule(version, b[i]!, holidays))) return false
  }
  return true
}

export async function grade(
  { rules, answer, holidays }: (typeof pastRoutes)[number],
  { draft, problems }: DraftResult,
) {
  const right = draft && (await sameVersions(versionsAfter(draft, rules), answer, holidays))
  if (right) return problems.length ? 'right, but refused' : 'right'
  return problems.length ? 'wrong, caught' : 'WRONG, MISSED'
}
