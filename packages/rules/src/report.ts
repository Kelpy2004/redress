import { stringify } from 'yaml'
import { compareRules, type Person } from './compare.ts'
import type { DraftResult } from './draft.ts'
import type { PackRoute, Rule } from './packs.ts'

const list = (lines: string[]) => lines.map((line) => `- ${line}`).join('\n')

function describe(person: Person | null, rules: Rule[]) {
  if (!person) return 'nobody'
  const { answer, cause, complaint, written, reply, was, now } = person
  const usesCause = rules.some((rule) => rule.closes.some(({ of }) => of.includes('cause')))
  const story = [
    usesCause && `problem on ${cause}`,
    `complained on ${complaint}`,
    written !== complaint && `in writing on ${written}`,
    answer === 'none' && 'no answer yet',
    answer === 'reply' && `an ordinary reply on ${reply}`,
    answer === 'finalReply' && `a final response on ${reply}`,
  ].filter(Boolean)
  const changes = [
    was.opens !== now.opens &&
      `Opens ${now.opens ?? 'on no set day'}, was ${was.opens ?? 'on no set day'}.`,
    was.closes !== now.closes &&
      `Last day ${now.closes ?? 'not set'}, was ${was.closes ?? 'not set'}.`,
  ].filter(Boolean)
  return `${story.join(', ')}. ${changes.join(' ')}`
}

export async function reportOn(route: PackRoute, { draft, problems, tries }: DraftResult) {
  const parts = [`# ${route.name} (${route.id})`, `Page: ${route.source.url}`]
  if (!draft) parts.push('No draft.')
  else if (draft.kind === 'unchanged') {
    parts.push('The model says nothing changed.')
  } else {
    const { rule, quotes, kind } = draft
    const current = route.rules.at(-1)!
    const affected = await compareRules(current, rule, route.holidays)
    const who = (person: Person | null) => describe(person, [current, rule])
    let title = 'Correction to the current version:'
    if (kind === 'newVersion')
      title = `New version, for complaints made from ${rule.complaintsFrom}:`
    else if (!rule.complaintsFrom)
      title =
        'Correction. The page gives no start date, so find out when it changed and whether older complaints still need the old version:'
    parts.push(
      title,
      `\`\`\`yaml\n${stringify(rule).trim()}\n\`\`\``,
      'From the page:',
      quotes.map((quote) => `> ${quote}`).join('\n>\n'),
      'Who it affects:',
      list([
        `Opens later: ${who(affected.opensLater)}`,
        `Opens sooner: ${who(affected.opensSooner)}`,
        `Closes sooner: ${who(affected.closesSooner)}`,
        `Closes later: ${who(affected.closesLater)}`,
      ]),
    )
  }
  if (problems.length) {
    parts.push(`Do not approve this. After ${tries} tries:\n\n${list(problems)}`)
  } else if (draft?.kind === 'unchanged') {
    parts.push('The checks only know that the old wording is still on the page.')
  } else {
    parts.push(
      "The checks found no problems. They can't tell whether a number belongs to this route, so read the page before you approve it.",
    )
  }
  return `${parts.join('\n\n')}\n`
}
