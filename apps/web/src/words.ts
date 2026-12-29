import type { Route } from '@redress/rules'
import type { Rule, Sector } from '@redress/rules/packs'
import type { Contact } from './complaint.ts'

export const companies: Record<Sector, string> = {
  banking: 'a bank',
  payments: 'a payment company',
  insurance: 'an insurer',
  telecom: 'a phone or internet company',
  energy: 'an energy supplier',
  ecommerce: 'an online shop',
  airline: 'an airline',
  other: 'another company',
}

export const sectorNames: Record<Sector, string> = {
  banking: 'Banking',
  payments: 'Payments',
  insurance: 'Insurance',
  telecom: 'Phone and internet',
  energy: 'Energy',
  ecommerce: 'Online shopping',
  airline: 'Flights',
  other: 'Everything else',
}

const regionNames = new Intl.DisplayNames('en-GB', { type: 'region' })
export const countryName = (code: string) => regionNames.of(code)!

const dates = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' })
export const displayDate = (date: string) => dates.format(Date.parse(date))

const formatOf = (currency: string) =>
  new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    trailingZeroDisplay: 'stripIfInteger',
  })
const decimalsOf = (currency: string) => formatOf(currency).resolvedOptions().maximumFractionDigits!

export const displayMoney = (amount: number, currency: string) =>
  formatOf(currency).format(amount / 10 ** decimalsOf(currency))

// null when it could mean two things, like "12,50"
export function readMoney(text: string, currency: string): number | null {
  const match = text.trim().match(/^(\d+|\d{1,3}(?:,\d{2,3})*,\d{3})(?:\.(\d+))?$/)
  const decimals = decimalsOf(currency)
  if (!match || (match[2]?.length ?? 0) > decimals) return null
  return Number(match[1]!.replaceAll(',', '') + (match[2] ?? '').padEnd(decimals, '0'))
}

export function named(name: string) {
  if (/^(AirSewa|AviationADR)/.test(name)) return name
  const isTitle = name.startsWith('Ombudsman') || !/^\w+ [a-z]/.test(name)
  return `the ${isTitle ? name : name[0]!.toLowerCase() + name.slice(1)}`
}

export function ruleInWords({ clock, wait, opensOn, closes }: Rule) {
  const complain = clock === 'written' ? 'complain in writing' : 'complain'
  const after =
    wait === 'ask'
      ? "when the company's own time to answer is over"
      : wait && `${wait} after you ${complain}`
  const reply =
    opensOn &&
    {
      finalReply: 'when the company sends its final response',
      reply: 'when the company says no',
    }[opensOn]
  const opening = [after, reply].filter(Boolean).join(', or ')

  const starts = {
    opening: 'after it opens',
    waitEnd: "after the company's time runs out",
    lastContact: 'after your last contact with it',
    reply: 'after that response',
    cause: 'after the problem',
  }
  const limits = closes.map(({ within, of, stoppedBy }) => {
    const from = of.map((name) => starts[name]).join(' or ') + (of[1] ? ', whichever is later' : '')
    return `Closes ${within} ${from}${stoppedBy ? ', unless you complained to the company in time' : ''}.`
  })
  return {
    opens: opening ? `Opens ${opening}.` : 'Open at any time.',
    closes: limits.join(' ') || 'No closing date in the rule.',
  }
}

export function readDeviceId(typed: string) {
  const id = typed.toLowerCase().replace(/[\s-]/g, '')
  if (!/^[0-9a-f]{32}$/.test(id)) {
    throw new Error('A device id has 32 characters, only numbers and the letters a to f.')
  }
  return id
}

export function contactText(
  { level, type, outcome, final }: Contact,
  company: string,
  routes: Route[],
) {
  const who = routes.find(({ id }) => id === level)?.name ?? company
  if (type === 'filed') return `You complained to ${who}`
  if (type === 'chase') return `You chased ${who}`
  if (type === 'promise') return `${who} promised something`
  const answer = {
    rejected: 'said no',
    partial: 'offered part of it',
    accepted: 'accepted your complaint',
  }[outcome!]
  return `${who} ${answer}${final ? ', as its final response' : ''}`
}
