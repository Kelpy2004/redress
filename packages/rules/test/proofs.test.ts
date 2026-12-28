import * as fc from 'fast-check'
import { describe, expect, it, vi } from 'vitest'
import { addPeriod } from '../src/dates.ts'
import { packs, type Rule } from '../src/packs.ts'
import {
  anyOf,
  findLockout,
  findWorseOff,
  fixed,
  isBefore,
  isOn,
  not,
  Question,
  solveRule,
  unknownCase,
} from '../src/prover.ts'
import { routesFor } from '../src/routes.ts'

// one proof can take a few seconds, more on CI
vi.setConfig({ testTimeout: 120_000 })

const rules = packs.flatMap(({ countries, holidays, routes }) =>
  routes.flatMap(({ id, sectors, rules }) =>
    rules.map((rule, i) => ({
      id,
      rule,
      holidays,
      country: countries[0]!,
      sector: sectors[0]!,
      until: rules[i + 1]?.complaintsFrom,
    })),
  ),
)
const ruleOf = (id: string) => rules.findLast((r) => r.id === id)!
const energy = ruleOf('gb-energy-ombudsman').rule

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
      picked: fc.constantFrom(...rules.filter(({ rule }) => rule.wait !== 'ask')),
      cause: fc.integer({ min: 0, max: 1500 }).map((n) => date('2020-01-01', n)),
      complainedAfter: days,
      repliedAfter: fc.option(days),
    })
    await fc.assert(
      fc.asyncProperty(random, async ({ picked, cause, complainedAfter, repliedAfter }) => {
        const { rule, holidays, country, sector, id, until } = picked
        const complaint = date(cause, complainedAfter)
        fc.pre(!rule.complaintsFrom || complaint >= rule.complaintsFrom)
        fc.pre(!until || complaint < until)
        const replyDate = repliedAfter === null ? undefined : date(complaint, repliedAfter)
        const reply = replyDate ? { date: replyDate, outcome: 'rejected' as const } : undefined
        const lastContact = replyDate ?? complaint
        const written = complaint
        const engine = routesFor(
          {
            country,
            companyCountry: 'FR',
            sector,
            cause,
            complaint,
            written,
            reply,
            finalReply: reply,
            lastContact,
          },
          complaint,
        ).find((route) => route.id === id)!

        const q = new Question()
        const facts = unknownCase(q, reply !== undefined)
        q.assume(isOn(facts.cause, cause), isOn(facts.complaint, complaint))
        if (facts.reply) q.assume(isOn(facts.reply, lastContact))
        const { opening, limits } = solveRule(q, rule, facts, holidays)
        const solved = await q.example({ ...facts, opening })
        expect(solved?.opening ?? null).toBe(engine.opens)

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
  it('nobody who complained in time is shut out while the company answers', async () => {
    const shutOut = new Set<string>()
    for (const { id, rule, holidays } of rules) {
      for (const replied of [false, true]) {
        if (await findLockout(rule, holidays, replied)) shutOut.add(id)
      }
    }
    // the six years here run until the ombudsman has the complaint, and the note warns about it
    expect([...shutOut]).toEqual(['au-afca'])
  })

  it('the planned six-week energy rule leaves nobody worse off', async () => {
    const planned: Rule = { ...energy, wait: '6 weeks' }
    expect(await findWorseOff(energy, planned, [], false)).toBeNull()
    expect(await findWorseOff(energy, planned, [], true)).toBeNull()
  })

  it('finds a person who loses out when a period gets shorter by a few days', async () => {
    const shorter: Rule = { ...energy, closes: [{ within: '360 days', of: ['reply'] }] }
    const person = await findWorseOff(energy, shorter, [], true)
    expect(addPeriod(person!.reply!, '360 days') < addPeriod(person!.reply!, '12 months')).toBe(
      true,
    )
  })

  it('refuses to compare when only one version has an opening date', async () => {
    const anytime: Rule = { closes: energy.closes, clock: 'complaint' }
    await expect(findWorseOff(energy, anytime, [], false)).rejects.toThrow('opening date')
    await expect(findWorseOff(anytime, energy, [], false)).rejects.toThrow('opening date')
  })

  it('a month and 30 days are different periods, and 8 weeks and 56 days are the same', async () => {
    const differ = async (a: string, b: string) => {
      const q = new Question()
      const start = q.day()
      const [x, y] = [q.add(start, a), q.add(start, b)]
      q.assume(anyOf([isBefore(x, y), isBefore(y, x)]))
      return (await q.example({ start })) !== null
    }
    expect(await differ('1 month', '30 days')).toBe(true)
    expect(await differ('8 weeks', '56 days')).toBe(false)
    expect(await differ('12 months', '1 year')).toBe(false)
  })
})
