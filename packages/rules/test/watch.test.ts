import { expect, it, vi } from 'vitest'
import { parse } from 'yaml'
import { packRoutes, type Rule } from '../src/packs.ts'
import { pageText } from '../src/sources.ts'
import { fingerprint, newSentences, withRules, watchRoute } from '../src/watch.ts'

vi.setConfig({ testTimeout: 60_000 })

const before = pageText(`
  <h2>Waiting</h2><p>Your provider has 8 weeks to reply. We&rsquo;re free to use.</p>
  <table><tr><td>Letter</td><td>12 months</td></tr></table>`)
const after = pageText(`
  <h2>Waiting</h2><p>Until 7 April 2026 your provider had 8 weeks to reply.</p>
  <p>For complaints from 8 April 2026 it has six weeks. We're  free to use!</p>
  <table><tr><td>Letter</td><td>12 months</td></tr></table>`)

const telecom = packRoutes.find((route) => route.id === 'gb-telecom-adr')!
const [old, current] = telecom.rules as [Rule, Rule]
const route = {
  ...telecom,
  rules: [old],
  source: { ...telecom.source, mentions: ['8 weeks', '12 months'] },
}
const quotes = ['For complaints from 8 April 2026 it has six weeks.']
const never = () => Promise.reject(new Error('the model was asked'))

it('finds the sentences that are new, whatever happens to layout and punctuation', () => {
  expect(newSentences(before, fingerprint(before))).toEqual([])
  expect(newSentences(after, fingerprint(before))).toEqual([
    'Until 7 April 2026 your provider had 8 weeks to reply.',
    'For complaints from 8 April 2026 it has six weeks.',
  ])
})

it('keeps no readable text from the page', () => {
  for (const hash of fingerprint(before)) expect(hash).toMatch(/^[0-9a-f]{10}$/)
})

it('does not ask the model about a page that is the same, or one it sees for the first time', async () => {
  const same = await watchRoute(route, before, fingerprint(before), never)
  expect(same).toEqual({ fingerprint: fingerprint(before) })
  expect(await watchRoute(route, before, undefined, never)).toEqual(same)
})

it('drafts the new rule when the page changed', async () => {
  const draft = { kind: 'newVersion', rule: current, quotes }
  const ask = async () => JSON.stringify(draft)
  const watched = await watchRoute(route, after, fingerprint(before), ask)
  expect(watched.rules).toEqual([old, current])
  expect(watched.fingerprint).toEqual(fingerprint(after))
  expect(watched.report).toContain('Opens 2026-05-20, was 2026-06-03.')
})

it('shows new sentences with a number even when the model says nothing changed', async () => {
  const watched = await watchRoute(route, after, fingerprint(before), async () => {
    return '{"kind":"unchanged"}'
  })
  expect(watched.rules).toBeUndefined()
  expect(watched.report).toContain('The model says nothing changed.')
  expect(watched.report).toContain('- For complaints from 8 April 2026 it has six weeks.')
  const renamed = `${before}\nWe moved to a new office.`
  const quiet = await watchRoute(route, renamed, fingerprint(before), async () => {
    return '{"kind":"unchanged"}'
  })
  expect(quiet.report).toContain('No new sentence has a period or a date in it.')
})

it('asks again next week when a draft never passed the checks', async () => {
  const wrong = { kind: 'newVersion', rule: { ...current, wait: '7 weeks' }, quotes }
  const watched = await watchRoute(route, after, fingerprint(before), async () =>
    JSON.stringify(wrong),
  )
  expect(watched.rules).toBeUndefined()
  expect(watched.fingerprint).toEqual(fingerprint(before))
  expect(watched.report).toContain('Do not approve this.')
})

it('changes one route in a pack file and not a character of the rest', () => {
  const start = `name: Test
# checked by hand
routes:
  - id: first
    rules: [{}]
    note: >-
      A long note that somebody wrapped by hand at a width
      of their own choosing.
  - id: second
    # why this route is here
`
  const end = `    note: Keep me
`
  const file = `${start}    rules:
      - wait: 8 weeks
        closes: [{ within: 1 year, of: [reply] }]
${end}`
  const changed = withRules(file, 'second', [old, { ...current, closes: [] }])
  expect(changed.startsWith(start)).toBe(true)
  expect(changed.endsWith(end)).toBe(true)
  expect(parse(changed).routes[1]).toEqual({
    id: 'second',
    rules: [
      {
        wait: '8 weeks',
        opensOn: 'finalReply',
        closes: [{ within: '12 months', of: ['reply'] }],
      },
      { complaintsFrom: '2026-04-08', wait: '6 weeks', opensOn: 'finalReply' },
    ],
    note: 'Keep me',
  })
  expect(parse(withRules(file, 'first', [current])).routes[0].rules).toHaveLength(1)
})
