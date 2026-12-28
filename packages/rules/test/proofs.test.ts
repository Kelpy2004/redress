import * as fc from 'fast-check'
import { describe, expect, it, vi } from 'vitest'
import { addPeriod } from '../src/dates.ts'
import { packs, type Rule } from '../src/packs.ts'
import {
  answers,
  anyOf,
  type Effect,
  findAffected,
  findLockout,
  fixed,
  isBefore,
  isOn,
  not,
  Question,
  sameRule,
  solveRule,
  unknownCase,
} from '../src/prover.ts'
import { timing } from '../src/routes.ts'

// one proof can take a few seconds, more on CI
vi.setConfig({ testTimeout: 120_000 })

const rules = packs.flatMap(({ holidays, routes }) =>
  routes.flatMap(({ id, rules }) => rules.map((rule) => ({ id, rule, holidays }))),
)
const ruleOf = (id: string) => rules.findLast((r) => r.id === id)!
const energy = ruleOf('gb-energy-ombudsman').rule
const insurance = ruleOf('in-insurance-ombudsman').rule

const date = (from: string, days: number) => addPeriod(from, `${days} days`)

describe('the solver', () => {
  it('counts periods the way the engine does', async () => {
    const { holidays } = ruleOf('gb-financial-ombudsman-payments')
    const periods = ['57 days', '8 weeks', '1 month', '24 months', '6 years', '15 business days']
    for (const start of ['2024-01-31', '2024-02-29', '2026-12-24', '2027-03-25', '2028-12-22']) {
      for (const period of periods) {
        const q = new Question()
        const from = q.day()
        q.assume(isOn(from, start))
        const end = q.add(from, period, holidays)
        expect(await q.example({ end })).toEqual({ end: addPeriod(start, period, holidays) })
      }
    }
  })

  it('gives the same opening and last day as the engine', async () => {
    const days = fc.integer({ min: 0, max: 2500 })
    const random = fc.record({
      picked: fc.constantFrom(...rules),
      cause: fc.integer({ min: 0, max: 1500 }).map((n) => date('2020-01-01', n)),
      complainedAfter: days,
      wroteAfter: fc.integer({ min: 0, max: 60 }),
      repliedAfter: days,
      answer: fc.constantFrom(...answers),
      responseDays: fc.integer({ min: 1, max: 120 }),
    })
    await fc.assert(
      fc.asyncProperty(random, async ({ picked, cause, answer, responseDays, ...after }) => {
        const { rule, holidays } = picked
        const complaint = date(cause, after.complainedAfter)
        const written = date(complaint, after.wroteAfter)
        const replyDate = answer === 'none' ? undefined : date(written, after.repliedAfter)
        const reply = replyDate ? { date: replyDate, outcome: 'rejected' as const } : undefined
        const finalReply = answer === 'finalReply' ? reply : undefined
        const lastContact = replyDate ?? complaint
        const engine = timing(
          rule,
          { cause, complaint, written, reply, finalReply, lastContact, responseDays },
          holidays,
        )

        const q = new Question()
        const facts = unknownCase(q, answer)
        q.assume(isOn(facts.cause, cause), isOn(facts.complaint, complaint))
        q.assume(isOn(facts.written, written), q.companyDays.eq(responseDays))
        if (facts.reply) q.assume(isOn(facts.reply, lastContact))
        const { opening, limits } = solveRule(q, rule, facts, holidays)
        const solved = await q.example({ cause: facts.cause, opening })
        expect(solved?.opening).toBe(engine.opening)

        const closesOn = limits.map(({ day, applies }) =>
          engine.closes ? applies.and(isOn(day, engine.closes)) : applies,
        )
        const sooner = limits.map(({ day, applies }) =>
          engine.closes ? applies.and(isBefore(day, fixed(engine.closes))) : applies,
        )
        q.assume(engine.closes ? anyOf([not(anyOf(closesOn)), ...sooner]) : anyOf(closesOn))
        expect(await q.example({})).toBeNull()
      }),
      { numRuns: 150 },
    )
  })
})

describe('proofs about every possible case from 2001 to 2060', () => {
  const affected = async (effect: Effect, older: Rule, newer: Rule) => {
    for (const answer of answers) {
      const person = await findAffected([effect], older, newer, { holidays: [], answer })
      if (person) return person
    }
    return null
  }

  it('nobody who complained in time is shut out while the company answers', async () => {
    const shutOut = new Set<string>()
    for (const { id, rule, holidays } of rules) {
      for (const answer of answers) {
        if (await findLockout(rule, holidays, answer)) shutOut.add(id)
      }
    }
    // the six years here run until the ombudsman has the complaint, and the note warns about it
    expect([...shutOut]).toEqual(['au-afca'])
  })

  it('the planned six-week energy rule leaves nobody worse off', async () => {
    const planned: Rule = { ...energy, wait: '6 weeks' }
    expect(await affected('opensLater', energy, planned)).toBeNull()
    expect(await affected('closesSooner', energy, planned)).toBeNull()
    expect(await affected('opensSooner', energy, planned)).not.toBeNull()
  })

  it('finds a person who loses out when a period gets shorter by a few days', async () => {
    const shorter: Rule = { ...energy, closes: [{ within: '360 days', of: ['reply'] }] }
    const person = await affected('closesSooner', energy, shorter)
    expect(addPeriod(person!.reply!, '360 days') < addPeriod(person!.reply!, '12 months')).toBe(
      true,
    )
    expect(await affected('closesLater', energy, shorter)).toBeNull()
  })

  it('notices when an ordinary reply stops opening the route', async () => {
    const anyReply: Rule = { ...energy, opensOn: 'reply' }
    expect(await affected('opensLater', anyReply, energy)).not.toBeNull()
    expect(await affected('opensSooner', energy, anyReply)).not.toBeNull()
  })

  it('notices when only a written complaint starts the clock', async () => {
    const anyComplaint: Rule = { ...insurance, clock: 'complaint' }
    expect(await affected('opensLater', anyComplaint, insurance)).not.toBeNull()
    expect(await affected('opensLater', insurance, anyComplaint)).toBeNull()
  })

  it('notices when a route that was always open gets a wait', async () => {
    const anytime: Rule = { ...energy, wait: undefined, opensOn: undefined, closes: [] }
    const dated: Rule = { ...energy, closes: [] }
    expect(await affected('opensLater', anytime, dated)).not.toBeNull()
    expect(await affected('opensSooner', anytime, dated)).toBeNull()
    expect(await affected('opensSooner', dated, anytime)).not.toBeNull()
  })

  it('shows a new version on its first day, and never blames it for older complaints', async () => {
    const newer: Rule = { ...energy, wait: '6 weeks', complaintsFrom: '2026-04-08' }
    expect((await affected('opensSooner', energy, newer))!.complaint).toBe('2026-04-08')

    // a month is only shorter than 30 days around february, and 2060 is the solver's last year
    const older: Rule = { ...energy, wait: '30 days' }
    const month: Rule = { ...energy, wait: '1 month' }
    const lateMonth: Rule = { ...month, complaintsFrom: '2060-03-01' }
    expect(await affected('opensSooner', older, month)).not.toBeNull()
    expect(await affected('opensSooner', older, lateMonth)).toBeNull()
  })
  it('no rule in the packs differs from itself', async () => {
    for (const { rule, holidays } of rules) expect(await sameRule(rule, rule, holidays)).toBe(true)
  })

  it('reads 8 weeks and 56 days as the same rule, and a month and 30 days as different', async () => {
    const waiting = (wait: string): Rule => ({ ...energy, wait })
    expect(await sameRule(waiting('8 weeks'), waiting('56 days'), [])).toBe(true)
    expect(await sameRule(waiting('12 months'), waiting('1 year'), [])).toBe(true)
    expect(await sameRule(waiting('1 month'), waiting('30 days'), [])).toBe(false)
  })
})
