import { addPeriod } from './dates.ts'
import type { Pack, Rule, Sector } from './packs.ts'

type Outcome = 'rejected' | 'partial' | 'accepted'
interface Reply {
  date: string
  outcome?: Outcome
}

// every date is YYYY-MM-DD, as the person would read it on their own calendar
export interface Facts {
  country: string
  companyCountry?: string
  sector: Sector
  complaint?: string
  written?: string
  reply?: Reply
  finalReply?: Reply
  lastContact?: string
  cause?: string
  responseDays?: number
}

export interface Contact {
  type: string
  level: string
  date: string
  channel?: string
  outcome?: Outcome
  final?: boolean
}

type Need = 'complaint' | 'written' | 'cause' | 'responseDays'

export interface Route {
  id: string
  name: string
  portal: string
  source: string
  note: string
  state: 'unknown' | 'waiting' | 'open' | 'closed' | 'settled'
  opens: string | null
  closes: string | null
  needs: Need[]
  // the version of the rule that covers this complaint
  rule: Rule
}

const latest = (dates: string[]) => dates.reduce((a, b) => (a > b ? a : b))
const earliest = (dates: string[]) => dates.reduce((a, b) => (a < b ? a : b))

export function factsFrom(contacts: Contact[], today: string) {
  const company = contacts
    .filter((c) => c.level === 'company' && c.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date))
  const filed = company.filter((c) => c.type === 'filed')
  const complaint = filed[0]?.date
  if (!complaint) return {}

  const since = company.filter((c) => c.date >= complaint)
  const replies = since.filter((c) => c.type === 'reply')
  const asReply = (c?: Contact) => c && { date: c.date, outcome: c.outcome }
  return {
    complaint,
    written: filed.findLast((c) => c.channel !== 'phone')?.date,
    reply: asReply(replies.at(-1)),
    // a later email doesnt restart the filing window, so keep the first one
    finalReply: asReply(replies.find((c) => c.final)),
    lastContact: since.findLast((c) => ['reply', 'promise'].includes(c.type))?.date ?? complaint,
  }
}

export function timing(rule: Rule, facts: Omit<Facts, 'country' | 'sector'>, holidays: string[]) {
  const start = facts[rule.clock]
  const wait = rule.wait === 'ask' ? facts.responseDays && `${facts.responseDays} days` : rule.wait
  const waitEnd = start && wait ? addPeriod(start, wait, holidays) : undefined

  const answer = rule.opensOn && facts[rule.opensOn]
  const reply = start && answer && answer.date >= start ? answer : undefined
  const settled = reply?.outcome === 'accepted'
  const unhappy = reply?.outcome === 'rejected' || reply?.outcome === 'partial'
  const opening = reply ? (unhappy ? reply.date : undefined) : waitEnd

  const dates = {
    opening,
    waitEnd,
    lastContact: facts.lastContact,
    reply: reply?.date,
    cause: facts.cause,
  }
  const limits = rule.closes.flatMap(({ within, of, stoppedBy }) => {
    const from = of.map((name) => dates[name]).filter((date) => date !== undefined)
    if (from.length < of.length) return []
    const limit = addPeriod(latest(from), within)
    const stopped = stoppedBy && facts[stoppedBy] && facts[stoppedBy] <= limit
    return stopped ? [] : [limit]
  })

  const needs: Need[] = []
  if (!start && (rule.wait || rule.opensOn)) needs.push(rule.clock)
  if (rule.wait === 'ask' && !facts.responseDays) needs.push('responseDays')
  if (!facts.cause && rule.closes.some(({ of }) => of.includes('cause'))) needs.push('cause')
  return { opening, closes: limits.length ? earliest(limits) : undefined, settled, needs }
}

// the packs come from outside, because a browser has no files to read them from
export function routesFor(facts: Facts, today: string, packs: Pack[]): Route[] {
  return packs
    .filter((pack) => pack.countries.includes(facts.country))
    .flatMap((pack) =>
      pack.routes
        .filter((route) => route.sectors.includes(facts.sector))
        .filter(
          (route) =>
            !route.crossBorder ||
            (facts.companyCountry !== undefined &&
              facts.companyCountry !== facts.country &&
              pack.countries.includes(facts.companyCountry)),
        )
        .map(({ id, name, portal, note, source, rules }) => {
          const asOf = facts.complaint ?? today
          const rule = rules.findLast((r) => !r.complaintsFrom || r.complaintsFrom <= asOf)!
          const { opening, closes, settled, needs } = timing(rule, facts, pack.holidays)
          const anytime = !rule.wait && !rule.opensOn

          let state: Route['state'] = 'unknown'
          if (settled) state = 'settled'
          else if (closes && today > closes) state = 'closed'
          else if (anytime || (opening && opening <= today)) state = 'open'
          else if (opening) state = 'waiting'
          return {
            id,
            name,
            portal,
            source: source.url,
            note,
            state,
            opens: opening ?? null,
            closes: closes ?? null,
            needs,
            rule,
          }
        }),
    )
}
