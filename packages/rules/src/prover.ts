import { init, type Arith, type Bool as Formula } from 'z3-solver'
import { periodPattern } from './dates.ts'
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

export class Question {
  readonly #solver = new Solver('QF_LIA')
  #names = 0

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

  add(start: Day, period: string, holidays: string[] = []): Day {
    const [, digits, unit] = period.match(periodPattern)!
    const amount = Number(digits)
    if (unit === 'day') return this.#addDays(start, amount, amount)
    if (unit === 'week') return this.#addDays(start, amount * 7, amount * 7)
    if (unit === 'business day') return this.#addBusinessDays(start, amount, holidays)

    const months = unit === 'year' ? amount * 12 : amount
    const wraps = count(start.month.add(months % 12).ge(12))
    const year = start.year.add(Math.floor(months / 12)).add(wraps)
    const month = start.month.add(months % 12).sub(wraps.mul(12))
    const longest = monthLength({ year, month })
    return { year, month, day: If(start.day.gt(longest), longest, start.day) }
  }

  // the company's own period, which only the person can find out
  addUnknownWait(start: Day): Day {
    return this.#addDays(start, 1, 120)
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

  // dates that fit everything assumed, or null when there can't be any
  async example(days: Record<string, Day | undefined>): Promise<Record<string, string> | null> {
    const answer = await this.#solver.check()
    if (answer === 'unknown') throw new Error('The solver gave up, so this proves nothing.')
    if (answer === 'unsat') return null
    const model = this.#solver.model()
    const read = (part: Num) => Number(model.eval(part, true).toString())
    const dates = Object.entries(days).flatMap(([name, day]) => {
      if (!day) return []
      const parts = { year: read(day.year), month: read(day.month) + 1, day: read(day.day) }
      return [[name, Temporal.PlainDate.from(parts, { overflow: 'reject' }).toString()]]
    })
    return Object.fromEntries(dates)
  }
}

interface UnknownCase {
  cause: Day
  complaint: Day
  // an answer the person isn't happy with
  reply?: Day
}

export function unknownCase(q: Question, replied: boolean): UnknownCase {
  const cause = q.day()
  const complaint = q.day()
  q.assume(not(isBefore(complaint, cause)))
  if (!replied) return { cause, complaint }

  const reply = q.day()
  q.assume(not(isBefore(reply, complaint)))
  return { cause, complaint, reply }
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
  const { cause, complaint } = facts
  const reply = rule.opensOn && facts.reply
  let waitEnd: Day | undefined
  if (rule.wait === 'ask') waitEnd = q.addUnknownWait(complaint)
  else if (rule.wait) waitEnd = q.add(complaint, rule.wait, holidays)

  const opening = reply ?? waitEnd
  const dates = { cause, reply, waitEnd, opening, lastContact: facts.reply ?? complaint }
  const limits: Limit[] = rule.closes.flatMap(({ within, of, stoppedBy }) => {
    const from = of.map((name) => dates[name]).filter((day) => day !== undefined)
    if (from.length < of.length) return []
    const day = q.add(latest(from), within)
    return [{ day, applies: stoppedBy ? isBefore(day, complaint) : Bool.val(true) }]
  })
  return { opening, limits }
}

// someone who complained in time, but whose route shuts before it opens
export async function findLockout(rule: Rule, holidays: string[], replied: boolean) {
  const q = new Question()
  const facts = unknownCase(q, replied)
  const { opening, limits } = solveRule(q, rule, facts, holidays)
  if (!opening) return null
  q.assume(...limits.map(({ day }) => not(isBefore(day, facts.complaint))))
  q.assume(anyOf(limits.map(({ day, applies }) => And(applies, isBefore(day, opening)))))
  return q.example({ ...facts, opening })
}

// someone the new version of a rule makes wait longer, or gives less time to file
export async function findWorseOff(older: Rule, newer: Rule, holidays: string[], replied: boolean) {
  const q = new Question()
  const facts = unknownCase(q, replied)
  const was = solveRule(q, older, facts, holidays)
  const now = solveRule(q, newer, facts, holidays)
  // without a date a route is either always open or never opens, and null would look like a proof
  if (!was.opening !== !now.opening) throw new Error('Only one rule has an opening date.')
  const opensLater = was.opening && now.opening ? [isBefore(was.opening, now.opening)] : []
  const closesSooner = now.limits.map((limit) =>
    And(
      limit.applies,
      ...was.limits.map((old) => Or(Not(old.applies), isBefore(limit.day, old.day))),
    ),
  )
  q.assume(anyOf([...opensLater, ...closesSooner]))
  return q.example({ ...facts })
}
