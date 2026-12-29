import type { Route } from '@redress/rules'
import type { Complaint } from './complaint.ts'
import { displayDate, named } from './words.ts'

export interface Step {
  tone: 'start' | 'ask' | 'wait' | 'open' | 'due' | 'late' | 'filed' | 'done' | 'none'
  headline: string
  detail: string
}

const warnDays = 30
const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000

const missing = (company: string): Record<Route['needs'][number], string> => ({
  complaint: `Add the day you complained to ${company}.`,
  written: `Send ${company} a written complaint, or add the one you sent.`,
  responseDays: `Find out how many days ${company} has to answer.`,
  cause: 'Add the day the problem happened.',
})

function left(days: number) {
  if (days === 0) return 'Today is the last day.'
  return days === 1 ? '1 day left.' : `${days} days left.`
}

// what to do today, from the same dates the timeline shows
export function nextStep({ company, contacts }: Complaint, routes: Route[], today: string): Step {
  const filed = contacts.findLast(({ level, type }) => level !== 'company' && type === 'filed')
  const filedWith = routes.find(({ id }) => id === filed?.level)
  if (filed && filedWith) {
    return {
      tone: 'filed',
      headline: `You filed with ${named(filedWith.name)} on ${displayDate(filed.date)}.`,
      detail: 'Add its answer here when it comes.',
    }
  }
  if (!contacts.some(({ level, type }) => level === 'company' && type === 'filed')) {
    return {
      tone: 'start',
      headline: `Complain to ${company} first.`,
      detail: 'Keep the date and the reference number. The other dates are counted from that day.',
    }
  }
  if (routes.some(({ state }) => state === 'settled')) {
    return {
      tone: 'done',
      headline: `${company} accepted your complaint.`,
      detail: 'If it does not keep its word, add that as a new contact.',
    }
  }

  const byLastDay = (a: Route, b: Route) => (a.closes ?? '9').localeCompare(b.closes ?? '9')
  const open = routes.filter(({ state }) => state === 'open').sort(byLastDay)
  const due = open.find(({ closes }) => closes && daysBetween(today, closes) <= warnDays)
  if (due) {
    return {
      tone: 'due',
      headline: `File with ${named(due.name)} by ${displayDate(due.closes!)}.`,
      detail: left(daysBetween(today, due.closes!)),
    }
  }
  const opened = open.find(({ opens }) => opens)
  if (opened) return goTo(opened)
  const waiting = routes.find(({ state }) => state === 'waiting')
  if (waiting) {
    return {
      tone: 'wait',
      headline: `Give ${company} until ${displayDate(waiting.opens!)}.`,
      detail: `If it has not solved this by then, you can go to ${named(waiting.name)}.`,
    }
  }
  const unclear = routes.find(({ state, needs }) => state === 'unknown' && needs.length)
  if (unclear) {
    return {
      tone: 'ask',
      headline: missing(company)[unclear.needs[0]!],
      detail: `Then Redress can work out when ${named(unclear.name)} opens.`,
    }
  }
  if (open[0]) return goTo(open[0])
  const closed = routes.find(({ state }) => state === 'closed')
  if (closed) {
    return {
      tone: 'late',
      headline: `The last day for ${named(closed.name)} was ${displayDate(closed.closes!)}.`,
      detail:
        'Some schemes still accept a late complaint for a good reason. Ask before you give up.',
    }
  }
  const [unknown] = routes
  if (unknown) {
    return {
      tone: 'wait',
      headline: `Wait for ${company} to answer.`,
      detail: `When it says no, you can go to ${named(unknown.name)}.`,
    }
  }
  return {
    tone: 'none',
    headline: 'Redress has no route for this yet.',
    detail: 'You can still keep the record here. Ask a consumer advice service where you live.',
  }
}

function goTo({ name, opens, closes, rule }: Route): Step {
  let detail = 'It is open at any time.'
  if (closes) detail = `Last day: ${displayDate(closes)}.`
  else if (rule.closes.some(({ of }) => of.includes('reply')))
    detail =
      'The rule has no closing date yet. It gets one when the company sends its final response.'
  else if (opens) detail = 'The rule gives no last day.'
  return { tone: 'open', headline: `You can go to ${named(name)} now.`, detail }
}
