import { expect, it, vi } from 'vitest'
import type { Draft } from '../src/draft.ts'
import { grade, pastRoutes } from '../src/grade.ts'
import type { Rule } from '../src/packs.ts'

vi.setConfig({ testTimeout: 60_000 })

const telecom = pastRoutes.find((route) => route.id === 'gb-telecom-adr')!
const rule: Rule = {
  complaintsFrom: '2026-04-08',
  clock: 'complaint',
  wait: '42 days',
  opensOn: 'finalReply',
  closes: [{ within: '1 year', of: ['reply'] }],
}
const right: Draft = { kind: 'newVersion', rule, quotes: [] }
const graded = (draft: Draft | undefined, problems: string[] = []) =>
  grade(telecom, { draft, problems, tries: 1 })

it('accepts the same rule written another way', async () => {
  expect(await graded(right)).toBe('right')
  expect(await graded(right, ['a check was too strict'])).toBe('right, but refused')
})

it('tells a wrong draft the checks caught from one they missed', async () => {
  const late: Draft = { ...right, rule: { ...rule, complaintsFrom: '2026-04-09' } }
  expect(await graded(late, ['No quote contains "2026-04-09".'])).toBe('wrong, caught')
  expect(await graded(late)).toBe('WRONG, MISSED')
  expect(await graded({ ...right, rule: { ...rule, wait: '8 weeks' } })).toBe('WRONG, MISSED')
  expect(await graded({ ...right, kind: 'correction' })).toBe('WRONG, MISSED')
  expect(await graded({ kind: 'unchanged' })).toBe('WRONG, MISSED')
  expect(await graded(undefined, ['The answer is not valid JSON.'])).toBe('wrong, caught')
})

it('has a past rule for four routes, and each one differs from the current pack', async () => {
  const changed = pastRoutes.filter((route) => route.rules !== route.answer)
  expect(changed.map((route) => route.id).sort()).toEqual([
    'au-afca',
    'gb-financial-ombudsman',
    'gb-financial-ombudsman-payments',
    'gb-telecom-adr',
  ])
  for (const route of changed) {
    const unchanged = { draft: { kind: 'unchanged' as const }, problems: [], tries: 1 }
    expect(await grade(route, unchanged)).toBe('WRONG, MISSED')
  }
})
