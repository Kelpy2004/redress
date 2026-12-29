import * as fc from 'fast-check'
import { expect, it, vi } from 'vitest'
import { compareRules, type Dates } from '../src/compare.ts'
import { addPeriod } from '../src/dates.ts'
import { packRoutes, type Rule } from '../src/packs.ts'
import { reportOn } from '../src/report.ts'
import { type Facts, timing } from '../src/routes.ts'

vi.setConfig({ testTimeout: 120_000 })

const routeOf = (id: string) => packRoutes.find((route) => route.id === id)!
const [eightWeeks, sixWeeks] = routeOf('gb-telecom-adr').rules as [Rule, Rule]

it('shows who the 2026 telecoms change affects', async () => {
  expect(await compareRules(eightWeeks, sixWeeks, [])).toEqual({
    opensLater: null,
    opensSooner: {
      answer: 'none',
      cause: '2026-04-08',
      complaint: '2026-04-08',
      written: '2026-04-08',
      was: { opens: '2026-06-03', closes: undefined },
      now: { opens: '2026-05-20', closes: undefined },
    },
    closesSooner: null,
    closesLater: null,
  })
})

it('agrees with the engine about who a change affects', async () => {
  const afca = routeOf('au-afca').rules[0]!
  const insurance = routeOf('in-insurance-ombudsman').rules[0]!
  const rbi = routeOf('in-rbi-ombudsman').rules[0]!
  const payments = routeOf('gb-financial-ombudsman-payments')
  const changes: [Rule, Partial<Rule>, string[]?][] = [
    [eightWeeks, { wait: '2 months' }],
    [eightWeeks, { opensOn: 'reply' }],
    [eightWeeks, { closes: [{ within: '360 days', of: ['reply'] }] }],
    [afca, { wait: '45 days' }],
    [afca, { closes: [{ within: '2 years', of: ['reply'] }] }],
    [payments.rules[0]!, { wait: '8 weeks' }, payments.holidays],
    [insurance, { clock: 'complaint' }],
    [insurance, { wait: '30 days' }],
    [rbi, { closes: [{ within: '90 days', of: ['waitEnd'] }] }],
  ]

  const later = (date: string, days: number) => addPeriod(date, `${days} days`)
  const cases = await fc.sample(
    fc.record({
      cause: fc.integer({ min: 0, max: 800 }).map((n) => later('2020-01-01', n)),
      complainedAfter: fc.integer({ min: 0, max: 2400 }),
      wroteAfter: fc.integer({ min: 0, max: 60 }),
      repliedAfter: fc.option(fc.integer({ min: 0, max: 800 })),
      final: fc.boolean(),
      responseDays: fc.integer({ min: 1, max: 120 }),
    }),
    { numRuns: 3000 },
  )
  const facts = cases.map(({ cause, final, responseDays, ...after }) => {
    const complaint = later(cause, after.complainedAfter)
    const written = later(complaint, after.wroteAfter)
    const replied = after.repliedAfter === null ? undefined : later(written, after.repliedAfter)
    const reply = replied ? { date: replied, outcome: 'rejected' as const } : undefined
    const finalReply = final ? reply : undefined
    const lastContact = replied ?? complaint
    return { cause, complaint, written, reply, finalReply, lastContact, responseDays }
  })

  const datesFor = (rule: Rule, fact: Omit<Facts, 'country' | 'sector'>, holidays: string[]) => {
    const { opening, closes } = timing(rule, fact, holidays)
    return { opens: opening, closes }
  }
  // a route with no opening or no last day sorts after every date
  const never = '9999'
  const effectsOf = (was: Dates, now: Dates) => ({
    opensLater: (now.opens ?? never) > (was.opens ?? never),
    opensSooner: (now.opens ?? never) < (was.opens ?? never),
    closesSooner: (now.closes ?? never) < (was.closes ?? never),
    closesLater: (now.closes ?? never) > (was.closes ?? never),
  })

  const disagreements: unknown[] = []
  for (const [older, change, holidays = []] of changes) {
    const newer = { ...older, ...change }
    const affected = await compareRules(older, newer, holidays)
    const seen = facts.map((fact) =>
      effectsOf(datesFor(older, fact, holidays), datesFor(newer, fact, holidays)),
    )
    for (const effect of ['opensLater', 'opensSooner', 'closesSooner', 'closesLater'] as const) {
      const person = affected[effect]
      const agrees = person
        ? effectsOf(person.was, person.now)[effect]
        : !seen.some((happened) => happened[effect])
      if (!agrees) disagreements.push({ change, effect, person })
    }
  }
  expect(disagreements).toEqual([])
})

const quotes = ['For complaints made from 8 April 2026 it has six weeks.']
const telecomReport = `# Communications Ombudsman or CISAS (gb-telecom-adr)

Page: https://www.commsombudsman.org/faqs

New version, for complaints made from 2026-04-08:

\`\`\`yaml
complaintsFrom: 2026-04-08
clock: complaint
wait: 6 weeks
opensOn: finalReply
closes:
  - within: 12 months
    of:
      - reply
\`\`\`

From the page:

> For complaints made from 8 April 2026 it has six weeks.

Who it affects:

- Opens later: nobody
- Opens sooner: complained on 2026-04-08, no answer yet. Opens 2026-05-20, was 2026-06-03.
- Closes sooner: nobody
- Closes later: nobody

The checks found no problems. They can't tell whether a number belongs to this route, so read the page before you approve it.
`

it('writes a report a reviewer can check', async () => {
  const route = { ...routeOf('gb-telecom-adr'), rules: [eightWeeks] }
  const draft = { kind: 'newVersion' as const, rule: sixWeeks, quotes }
  expect(await reportOn(route, { draft, problems: [], tries: 1 })).toBe(telecomReport)
})

it('warns about a change with no date and a draft that still has problems', async () => {
  const afca = routeOf('au-afca')
  const [rule] = afca.rules as [Rule]
  const route = { ...afca, rules: [{ ...rule, wait: '45 days' }] }
  const draft = { kind: 'correction' as const, rule, quotes }
  const problems = ['No quote contains "30 days".']
  const report = await reportOn(route, { draft, problems, tries: 3 })
  expect(report).toContain('Correction. The page gives no start date, so find out when it changed')
  expect(report).toContain('Do not approve this. After 3 tries:\n\n- No quote contains "30 days".')
})

it('says so when there is no draft or nothing changed', async () => {
  const route = routeOf('au-afca')
  const none = { draft: undefined, problems: ['The answer is not valid JSON.'], tries: 3 }
  expect(await reportOn(route, none)).toContain('No draft.')
  const same = { draft: { kind: 'unchanged' as const }, problems: [], tries: 1 }
  expect(await reportOn(route, same)).toBe(`# Australian Financial Complaints Authority (au-afca)

Page: https://www.lawhandbook.sa.gov.au/ch09s04.php

The model says nothing changed.

The checks only know that the old wording is still on the page.
`)
})
