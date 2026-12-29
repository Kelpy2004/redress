import { init, type Arith, type Bool as Formula } from 'z3-solver'
import { addPeriod, periodPattern } from './dates.ts'
import type { Rule } from './packs.ts'

type Num = Arith<'rules'>
type Condition = Formula<'rules'>

// a date the solver is free to choose, month is 0 to 11
interface Day {
  year: Num
  month: Num
  day: Num
}

interface Limit {
  day: Day
  applies: Condition
}

const { Context } = await init()
const { Int, Bool, If, And, Or, Not, Solver } = Context('rules')

// every fourth year is a leap year in this range
const firstYear = 2001
const lastYear = 2060
const longestCompanyPeriod = 120
const monthLengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
const daysBefore = monthLengths.map((_, i) => monthLengths.slice(0, i).reduce((a, b) => a + b, 0))

const pick = (index: Num, values: number[]) =>
  values.reduceRight<Num>((rest, value, i) => If(index.eq(i), Int.val(value), rest), Int.val(0))
const count = (condition: Condition) => If(condition, Int.val(1), Int.val(0))
const isLeap = (year: Num) => year.mod(4).eq(0)
const monthLength = ({ year, month }: Pick<Day, 'year' | 'month'>) =>
  pick(month, monthLengths).add(count(And(month.eq(1), isLeap(year))))
const monthIndex = ({ year, month }: Day) => year.mul(12).add(month)

// days since the end of 2000, and 1 jan 2001 was a monday
const serial = ({ year, month, day }: Day) => {
  const past = year.sub(firstYear)
  return past
    .mul(365)
    .add(past.div(4))
    .add(pick(month, daysBefore))
    .add(count(And(isLeap(year), month.gt(1))))
    .add(day)
}

export const fixed = (date: string): Day => {
  const { year, month, day } = Temporal.PlainDate.from(date)
  return { year: Int.val(year), month: Int.val(month - 1), day: Int.val(day) }
}
const serialOf = (date: string) =>
  Temporal.PlainDate.from('2000-12-31').until(date, { largestUnit: 'days' }).days

// comparing the parts is far quicker for the solver than comparing day counts
export const isBefore = (a: Day, b: Day) =>
  Or(
    a.year.lt(b.year),
    And(a.year.eq(b.year), a.month.lt(b.month)),
    And(a.year.eq(b.year), a.month.eq(b.month), a.day.lt(b.day)),
  )
export const isOn = (day: Day, date: string) => {
  const on = fixed(date)
  return And(day.year.eq(on.year), day.month.eq(on.month), day.day.eq(on.day))
}
export const anyOf = (conditions: Condition[]) => Or(Bool.val(false), ...conditions)
export const not = (condition: Condition) => Not(condition)

// 8 weeks is always 56 days, and 1 year is always 12 months
const plainest = (period: string) =>
  period
    .replace(/^(\d+) weeks?$/, (_, n) => `${n * 7} days`)
    .replace(/^(\d+) years?$/, (_, n) => `${n * 12} months`)
const identical = (a: Day, b: Day) =>
  a.year.eqIdentity(b.year) && a.month.eqIdentity(b.month) && a.day.eqIdentity(b.day)

export class Question {
  readonly #solver = new Solver('QF_LIA')
  #names = 0
  #ends: { start: Day; length: string; end: Day }[] = []
  // the company's own period, which only the person can find out
  readonly companyDays = Int.const('companyDays')

  constructor() {
    this.#solver.set('timeout', 60_000)
    this.assume(this.companyDays.ge(1), this.companyDays.le(longestCompanyPeriod))
  }

  assume(...conditions: Condition[]) {
    this.#solver.add(...conditions)
  }

  day(): Day {
    const id = this.#names++
    const year = Int.const(`year${id}`)
    const month = Int.const(`month${id}`)
    const day = Int.const(`day${id}`)
    const date = { year, month, day }
    this.assume(year.ge(firstYear), year.le(lastYear), month.ge(0), month.le(11))
    this.assume(day.ge(1), day.le(monthLength(date)))
    return date
  }

  // two rules often share a period, and solving it once is much quicker
  add(start: Day, period: string, holidays: string[] = []): Day {
    const length = plainest(period)
    const known = this.#ends.find((e) => e.length === length && identical(e.start, start))
    if (known) return known.end
    const end = this.#end(start, length, holidays)
    // a later start never ends earlier, and saying so spares the solver from working it out
    for (const other of this.#ends.filter((e) => e.length === length)) {
      this.assume(Or(isBefore(start, other.start), not(isBefore(end, other.end))))
      this.assume(Or(isBefore(other.start, start), not(isBefore(other.end, end))))
    }
    this.#ends.push({ start, length, end })
    return end
  }

  #end(start: Day, length: string, holidays: string[]): Day {
    if (length === 'ask') {
      const end = this.#addDays(start, 1, longestCompanyPeriod)
      this.assume(serial(end).sub(serial(start)).eq(this.companyDays))
      return end
    }
    const [, digits, unit] = length.match(periodPattern)!
    const amount = Number(digits)
    if (unit === 'day') return this.#addDays(start, amount, amount)
    if (unit === 'business day') return this.#addBusinessDays(start, amount, holidays)

    const wraps = count(start.month.add(amount % 12).ge(12))
    const year = start.year.add(Math.floor(amount / 12)).add(wraps)
    const month = start.month.add(amount % 12).sub(wraps.mul(12))
    const longest = monthLength({ year, month })
    return { year, month, day: If(start.day.gt(longest), longest, start.day) }
  }

  // the bounds on months say nothing new, but the solver is far slower without them
  #addDays(start: Day, least: number, most: number): Day {
    const end = this.day()
    const days = serial(end).sub(serial(start))
    const months = monthIndex(end).sub(monthIndex(start))
    this.assume(days.ge(least), days.le(most))
    this.assume(months.ge(Math.floor(least / 31)), months.le(Math.floor(most / 28) + 1))
    return end
  }

  #addBusinessDays(start: Day, amount: number, holidays: string[]): Day {
    const closed = holidays
      .filter((date) => Temporal.PlainDate.from(date).dayOfWeek <= 5)
      .map(serialOf)
    const workedBy = (day: Num) => {
      const weekday = day.sub(1).mod(7)
      const weekdays = day
        .sub(1)
        .div(7)
        .mul(5)
        .add(If(weekday.ge(5), Int.val(5), weekday.add(1)))
      return closed.reduce<Num>((total, holiday) => total.sub(count(day.ge(holiday))), weekdays)
    }
    // a holiday pushes the end by three days at most
    const end = this.#addDays(start, amount, Math.ceil(amount / 5) * 7 + 7 + closed.length * 3)
    const last = serial(end)
    this.assume(workedBy(last).eq(workedBy(serial(start)).add(amount)), last.sub(1).mod(7).lt(5))
    this.assume(...closed.map((holiday) => last.neq(holiday)))
    return end
  }

  // values that fit everything assumed, or null when there can't be any
  async example(
    days: Record<string, Day | undefined>,
    numbers: Record<string, Num> = {},
  ): Promise<Record<string, string> | null> {
    const answer = await this.#solver.check()
    if (answer === 'unknown') throw new Error('The solver gave up, so this proves nothing.')
    if (answer === 'unsat') return null
    const model = this.#solver.model()
    const read = (part: Num) => model.eval(part, true).toString()
    const dates = Object.entries(days).flatMap(([name, day]) => {
      if (!day) return []
      const parts = { year: +read(day.year), month: +read(day.month) + 1, day: +read(day.day) }
      return [[name, Temporal.PlainDate.from(parts, { overflow: 'reject' }).toString()]]
    })
    const others = Object.entries(numbers).map(([name, number]) => [name, read(number)])
    return Object.fromEntries([...dates, ...others])
  }
}

// no answer yet, an ordinary "no" from support, or the company's final response
export const answers = ['none', 'reply', 'finalReply'] as const
type Answer = (typeof answers)[number]

interface UnknownCase {
  cause: Day
  complaint: Day
  written: Day
  // an answer the person isn't happy with
  reply?: Day
  finalReply?: Day
}

export function unknownCase(q: Question, answer: Answer): UnknownCase {
  const cause = q.day()
  const complaint = q.day()
  const written = q.day()
  q.assume(not(isBefore(complaint, cause)), not(isBefore(written, complaint)))
  if (answer === 'none') return { cause, complaint, written }

  const reply = q.day()
  q.assume(not(isBefore(reply, written)))
  const finalReply = answer === 'finalReply' ? reply : undefined
  return { cause, complaint, written, reply, finalReply }
}

const latest = (days: Day[]) =>
  days.reduce((a, b) => {
    const first = isBefore(b, a)
    return {
      year: If(first, a.year, b.year),
      month: If(first, a.month, b.month),
      day: If(first, a.day, b.day),
    }
  })

// the same steps as timing() in routes.ts, on dates nobody has picked yet
export function solveRule(q: Question, rule: Rule, facts: UnknownCase, holidays: string[]) {
  const start = facts[rule.clock]
  const reply = rule.opensOn && facts[rule.opensOn]
  const waitEnd = rule.wait ? q.add(start, rule.wait, holidays) : undefined
  const opening = reply ?? waitEnd
  const lastContact = facts.reply ?? facts.complaint
  const dates = { cause: facts.cause, reply, waitEnd, opening, lastContact }
  const limits: Limit[] = rule.closes.flatMap(({ within, of, stoppedBy }) => {
    const from = of.map((name) => dates[name]).filter((day) => day !== undefined)
    if (from.length < of.length) return []
    const day = q.add(latest(from), within)
    return [{ day, applies: stoppedBy ? isBefore(day, facts.complaint) : Bool.val(true) }]
  })
  return { opening, limits, anytime: !rule.wait && !rule.opensOn }
}

// someone who complained in time, but whose route shuts before it opens
export async function findLockout(rule: Rule, holidays: string[], answer: Answer) {
  const q = new Question()
  const facts = unknownCase(q, answer)
  const { opening, limits } = solveRule(q, rule, facts, holidays)
  if (!opening) return null
  q.assume(...limits.map(({ day }) => not(isBefore(day, facts.complaint))))
  q.assume(anyOf(limits.map(({ day, applies }) => And(applies, isBefore(day, opening)))))
  return q.example({ complaint: facts.complaint, opening })
}

type Solved = ReturnType<typeof solveRule>

function opensBefore(a: Solved, b: Solved) {
  if (a.opening && b.opening) return isBefore(a.opening, b.opening)
  // open to anyone, open from a date, or shut until a reply comes
  const rank = ({ anytime, opening }: Solved) => (anytime ? 0 : opening ? 1 : 2)
  return Bool.val(rank(a) < rank(b))
}

const closesBefore = (a: Solved, b: Solved) =>
  anyOf(
    a.limits.map((limit) =>
      And(
        limit.applies,
        ...b.limits.map((other) => Or(Not(other.applies), isBefore(limit.day, other.day))),
      ),
    ),
  )

const effects = {
  opensLater: (was: Solved, now: Solved) => opensBefore(was, now),
  opensSooner: (was: Solved, now: Solved) => opensBefore(now, was),
  closesSooner: (was: Solved, now: Solved) => closesBefore(now, was),
  closesLater: (was: Solved, now: Solved) => closesBefore(was, now),
}
export type Effect = keyof typeof effects

interface Situation {
  holidays: string[]
  answer: Answer
}

export type Affected = Record<'cause' | 'complaint' | 'written' | 'companyDays', string> &
  Partial<Record<'reply' | 'finalReply', string>>

// someone a new version of a rule affects in one of these ways
export async function findAffected(
  wanted: Effect[],
  older: Rule,
  newer: Rule,
  { holidays, answer }: Situation,
) {
  const start = newer.complaintsFrom
  const ask = (guess: (facts: UnknownCase) => Condition[]) => {
    const q = new Question()
    const facts = unknownCase(q, answer)
    const was = solveRule(q, older, facts, holidays)
    const now = solveRule(q, newer, facts, holidays)
    if (start) q.assume(not(isBefore(facts.complaint, fixed(start))))
    q.assume(anyOf(wanted.map((effect) => effects[effect](was, now))), ...guess(facts))
    return q.example({ ...facts }, { companyDays: q.companyDays }) as Promise<Affected | null>
  }

  // an ordinary case is quicker to find and easier to picture, but only the last one proves anything
  const day = start ?? '2026-06-01'
  const ordinary = ({ complaint, written, reply }: UnknownCase) => [
    isOn(complaint, day),
    isOn(written, day),
    ...(reply ? [isOn(reply, addPeriod(day, '1 month'))] : []),
  ]
  return (
    (await ask((facts) => [...ordinary(facts), isOn(facts.cause, day)])) ??
    (await ask(ordinary)) ??
    (await ask(() => []))
  )
}
export async function sameRule(a: Rule, b: Rule, holidays: string[]) {
  const all = Object.keys(effects) as Effect[]
  for (const answer of answers) {
    if (await findAffected(all, a, b, { holidays, answer })) return false
  }
  return true
}
