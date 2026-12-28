import { periodPattern } from './dates.ts'

const plain = (text: string) => text.replace(/\s+/g, ' ').toLowerCase()

// one line for each paragraph, list item or table row
export const pageText = (html: string) =>
  html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/<\/?(p|div|li|tr|h[1-6]|section|br)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#?\w+;/g, ' ')
    .replace(/ +/g, ' ')
    .replace(/ ?\n[ \n]*/g, '\n')
    .trim()

export async function readPage(url: string): Promise<string> {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) })
  const type = response.headers.get('content-type') ?? ''
  if (response.status !== 200 || !type.includes('html')) {
    throw new Error(`${response.status} ${type}`)
  }
  return pageText(await response.text())
}

export function missingPhrases(text: string, phrases: string[]): string[] {
  const page = plain(text)
  // whole words only, "8 weeks" isnt in "18 weeks"
  return phrases.filter((phrase) => !new RegExp(`\\b${RegExp.escape(plain(phrase))}\\b`).test(page))
}

// a model tidies up quotes and dashes when it copies a sentence, so only words and numbers count
export const words = (text: string) =>
  ` ${text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\b(\d+)(st|nd|rd|th)\b/g, '$1')
    .trim()} `

export const contains = (text: string, part: string) => words(text).includes(words(part))

const numbers = new Map([
  ...'one two three four five six seven eight nine ten eleven twelve'
    .split(' ')
    .map((word, i) => [i + 1, word] as const),
  [15, 'fifteen'],
  [30, 'thirty'],
  [60, 'sixty'],
  [90, 'ninety'],
])

function spellings(value: string): string[] {
  const period = value.match(periodPattern)
  if (!period) {
    const date = Temporal.PlainDate.from(value)
    return ['en-GB', 'en-US'].map((style) => date.toLocaleString(style, { dateStyle: 'long' }))
  }
  const amount = Number(period[1])
  const same: [number, string][] = [[amount, period[2]!]]
  if (period[2] === 'business day') same.push([amount, 'working day'])
  if (period[2] === 'week') same.push([amount * 7, 'day'])
  if (period[2] === 'day' && amount % 7 === 0) same.push([amount / 7, 'week'])
  if (period[2] === 'year') same.push([amount * 12, 'month'])
  if (period[2] === 'month' && amount % 12 === 0) same.push([amount / 12, 'year'])
  return same.flatMap(([n, unit]) =>
    [String(n), numbers.get(n)].flatMap((number) =>
      number ? [`${number} ${unit}`, `${number} ${unit}s`] : [],
    ),
  )
}

const amount = `(\\d+|${[...numbers.values()].join('|')})`
const months =
  'january|february|march|april|may|june|july|august|september|october|november|december'
const periodOrDate = new RegExp(
  `\\b(${amount} (\\w+ )?(day|week|month|year)s?|\\d{1,2} (${months}) \\d{4}|(${months}) \\d{1,2} \\d{4})\\b`,
)
export const hasPeriodOrDate = (text: string) => periodOrDate.test(words(text))

// a period like "8 weeks" or a date like "2026-04-08", however the text writes it
export const says = (text: string, value: string) =>
  spellings(value).some((spelling) => contains(text, spelling))
