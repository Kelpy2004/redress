import { createHash } from 'node:crypto'
import {
  Document,
  isScalar,
  isSeq,
  type Node,
  parseDocument,
  type Scalar,
  visit,
  type YAMLMap,
  type YAMLSeq,
} from 'yaml'
import { draftRule, type Message, versionsAfter } from './draft.ts'
import type { PackRoute, Rule } from './packs.ts'
import { reportOn } from './report.ts'
import { hasPeriodOrDate, words } from './sources.ts'

const sentencesOf = (text: string) =>
  text
    .split(/\n|(?<=[.?!])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => words(sentence).trim())
const hash = (sentence: string) =>
  createHash('sha256').update(words(sentence)).digest('hex').slice(0, 10)

// the text belongs to the page's owner, so only hashes of its sentences are kept
export const fingerprint = (text: string) => [...new Set(sentencesOf(text).map(hash))].sort()

export const newSentences = (text: string, known: string[]) =>
  sentencesOf(text).filter((sentence) => !known.includes(hash(sentence)))

interface Watched {
  fingerprint: string[]
  rules?: Rule[]
  report?: string
}

export async function watchRoute(
  route: PackRoute,
  text: string,
  known: string[] | undefined,
  ask: (messages: Message[]) => Promise<string>,
): Promise<Watched> {
  const current = fingerprint(text)
  if (!known || current.join() === known.join()) return { fingerprint: current }

  const result = await draftRule(route, text, ask)
  const numbers = newSentences(text, known).filter(hasPeriodOrDate)
  const seen = numbers.length
    ? `New on the page, with a period or a date:\n\n${numbers.map((s) => `- ${s}`).join('\n')}`
    : 'No new sentence has a period or a date in it.'
  const report = `${await reportOn(route, result)}\n${seen}\n`
  // keeping the old fingerprint brings the page back next week
  if (!result.draft || result.problems.length) return { fingerprint: known, report }
  if (result.draft.kind === 'unchanged') return { fingerprint: current, report }
  return { fingerprint: current, rules: versionsAfter(result.draft, route.rules), report }
}

// swaps only the text of one route's rules, so a reviewer sees nothing else in the diff
export function withRules(file: string, id: string, rules: Rule[]): string {
  const routes = parseDocument(file).get('routes') as YAMLSeq<YAMLMap<Scalar, Node>>
  const route = routes.items.find((item) => item.toJSON().id === id)!
  const { key, value } = route.items.find((pair) => pair.key.value === 'rules')!
  const [start] = key.range!
  const [, end] = value!.range!

  const written = new Document({
    rules: rules.map(({ clock, closes, ...rule }) => ({
      ...rule,
      ...(clock !== 'complaint' && { clock }),
      ...(closes.length && { closes }),
    })),
  })
  visit(written, {
    Pair: (_, pair) => {
      if (isScalar(pair.key) && pair.key.value === 'closes' && isSeq(pair.value)) {
        pair.value.flow = true
      }
    },
  })
  const indent = ' '.repeat(start - file.lastIndexOf('\n', start) - 1)
  const text = written.toString({ lineWidth: 0 }).trimEnd().replaceAll('\n', `\n${indent}`)
  return `${file.slice(0, start)}${text}\n${file.slice(end).replace(/^\n/, '')}`
}
