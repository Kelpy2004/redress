import type { Rule } from './packs.ts'
import { type Affected, answers, type Effect, findAffected } from './prover.ts'
import { timing } from './routes.ts'

export interface Dates {
  opens?: string
  closes?: string
}

export interface Person {
  answer: (typeof answers)[number]
  cause: string
  complaint: string
  written: string
  reply?: string
  was: Dates
  now: Dates
}

function datesFor(rule: Rule, person: Affected, holidays: string[]): Dates {
  const answer = (date?: string) => (date ? { date, outcome: 'rejected' as const } : undefined)
  const facts = {
    ...person,
    reply: answer(person.reply),
    finalReply: answer(person.finalReply),
    lastContact: person.reply ?? person.complaint,
    responseDays: Number(person.companyDays),
  }
  const { opening, closes } = timing(rule, facts, holidays)
  return { opens: opening, closes }
}

async function findPerson(effect: Effect, older: Rule, newer: Rule, holidays: string[]) {
  for (const answer of answers) {
    const example = await findAffected([effect], older, newer, { holidays, answer })
    if (!example) continue
    const { cause, complaint, written, reply } = example
    const was = datesFor(older, example, holidays)
    const now = datesFor(newer, example, holidays)
    return { answer, cause, complaint, written, reply, was, now }
  }
  return null
}

// one person for each way a new version changes things, or null when there can't be one
export async function compareRules(older: Rule, newer: Rule, holidays: string[]) {
  const find = (effect: Effect) => findPerson(effect, older, newer, holidays)
  return {
    opensLater: await find('opensLater'),
    opensSooner: await find('opensSooner'),
    closesSooner: await find('closesSooner'),
    closesLater: await find('closesLater'),
  }
}
