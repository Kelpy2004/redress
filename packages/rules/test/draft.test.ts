import { describe, expect, it, vi } from 'vitest'
import type { Rule } from '../src/packs.ts'
import { type Draft, draftRule, type Message, problemsWith } from '../src/draft.ts'
import { pageText } from '../src/sources.ts'

vi.setConfig({ testTimeout: 60_000 })

const text = pageText(`
  <h2>How long does my phone company have?</h2>
  <p>Until 7 April 2026 a phone company had 8 weeks to settle a complaint. For complaints made
  from <b>8 April 2026</b> it has six&nbsp;weeks.</p>
  <p>If it sends you a deadlock letter, you&rsquo;ve got 12 months from that letter to reach us.</p>
  <p>We pay refunds within 28 days of a decision.</p>
  <p>Complain within 6 years of the problem.</p>`)

const old: Rule = {
  clock: 'complaint',
  wait: '8 weeks',
  opensOn: 'finalReply',
  closes: [{ within: '12 months', of: ['reply'] }],
}
const route = {
  name: 'Phone Ombudsman',
  sectors: ['telecom' as const],
  rules: [old],
  holidays: [],
  source: {
    url: 'https://phone-ombudsman.example/faq',
    mentions: ['8 weeks', '12 months'],
    checkedOn: '2026-12-28',
  },
}
const quote = 'For complaints made from 8 April 2026 it has six weeks.'
const rule: Rule = { ...old, wait: '6 weeks', complaintsFrom: '2026-04-08' }
const right: Draft = { kind: 'newVersion', rule, quotes: [quote] }

const problems = (draft: Draft, on = route, page = text) => problemsWith(draft, on, page)

describe('checking a draft', () => {
  it('accepts a draft whose numbers are all in its quotes', async () => {
    expect(await problems(right)).toEqual([])
  })

  it('accepts the other ways a page writes the same period or date', async () => {
    const says = (page: string, changed: Partial<Rule>) =>
      problems({ kind: 'newVersion', rule: { ...rule, ...changed }, quotes: [page] }, route, page)
    expect(await says('From April 8, 2026 a firm has 42 days to answer.', {})).toEqual([])
    expect(
      await says('From 8th April 2026 it has fifteen working days.', { wait: '15 business days' }),
    ).toEqual([])
    expect(await says('From 8 April 2026 a firm has one year.', { wait: '12 months' })).toEqual([])
  })

  it('refuses a quote that is not on the page', async () => {
    const quotes = [quote, 'Every phone company agreed to this change.']
    expect(await problems({ ...right, quotes })).toEqual([
      'This quote is not on the page: "Every phone company agreed to this change."',
    ])
  })

  it('refuses a number or a date that no quote contains', async () => {
    const quotes = ['We pay refunds within 28 days of a decision.']
    expect(await problems({ ...right, quotes })).toEqual([
      'No quote contains "2026-04-08".',
      'No quote contains "6 weeks".',
    ])
  })

  it('does not find 6 weeks inside 16 weeks', async () => {
    const page = 'From 8 April 2026 a phone company has 16 weeks.'
    expect(await problems({ ...right, quotes: [page] }, route, page)).toEqual([
      'No quote contains "6 weeks".',
    ])
  })

  it('refuses "unchanged" when the wording of the current rule is gone', async () => {
    expect(await problems({ kind: 'unchanged' })).toEqual([])
    const page = 'A phone company has 6 weeks. You have 12 months from its letter.'
    expect(await problems({ kind: 'unchanged' }, route, page)).toEqual([
      'The page no longer says "8 weeks", so something changed.',
    ])
  })

  it('refuses versions that are out of order or have no start date', async () => {
    const message =
      'Each version after the first needs a later complaintsFrom, and the first has none.'
    const undated = { ...right, rule: { ...rule, complaintsFrom: undefined } }
    expect(await problems(undated)).toContain(message)
    expect(await problems({ ...right, kind: 'correction' })).toContain(message)
    const again = { ...route, rules: [old, rule] }
    expect(await problems({ ...right, rule: { ...rule, wait: '28 days' } }, again)).toContain(
      message,
    )
  })

  it('refuses a new version that works the same as the current one', async () => {
    const same: Draft = { ...right, rule: { ...rule, wait: '56 days' } }
    expect(await problems(same)).toContain('This rule gives the same dates as the current one.')
  })

  it('refuses a rule that newly shuts out people who complained in time', async () => {
    const closes: Rule['closes'] = [...old.closes, { within: '6 years', of: ['cause'] }]
    const quotes = [quote, 'Complain within 6 years of the problem.']
    const shut: Draft = { ...right, rule: { ...rule, closes }, quotes }
    expect((await problems(shut)).join()).toMatch(/^Someone who complained in time on 20/)
    closes[1]!.stoppedBy = 'complaint'
    expect(await problems(shut)).toEqual([])
  })

  it('catches most wrong drafts, and these are the ones only a person can catch', async () => {
    const change = (changed: Partial<Rule>, quotes = [quote]): Draft => ({
      ...right,
      rule: { ...rule, ...changed },
      quotes,
    })
    const refund = 'We pay refunds within 28 days of a decision.'
    const until = 'Until 7 April 2026 a phone company had 8 weeks to settle a complaint.'
    const wrong: Record<string, Draft> = {
      'says nothing changed': { kind: 'unchanged' },
      'wait off by one': change({ wait: '7 weeks' }),
      'days for weeks': change({ wait: '6 days' }),
      'business days for weeks': change({ wait: '42 business days' }),
      'start a day late': change({ complaintsFrom: '2026-04-09' }),
      'day and month swapped': change({ complaintsFrom: '2026-08-04' }),
      'start a year early': change({ complaintsFrom: '2025-04-08' }),
      'old wait kept': change({ wait: '8 weeks' }),
      'made-up filing limit': change({ closes: [{ within: '6 months', of: ['reply'] }] }),
      'refund period as the wait, no quote': change({ wait: '28 days' }),
      'refund period as the wait, quoted': change({ wait: '28 days' }, [quote, refund]),
      'last day of the old rule as the start': change({ complaintsFrom: '2026-04-07' }, [
        quote,
        until,
      ]),
      'filing limit dropped': change({ closes: [] }),
      'any reply opens it': change({ opensOn: 'reply' }),
    }
    const missed: string[] = []
    for (const [name, draft] of Object.entries(wrong)) {
      if (!(await problems(draft)).length) missed.push(name)
    }
    expect(missed).toEqual([
      'says nothing changed',
      'refund period as the wait, quoted',
      'last day of the old rule as the start',
      'filing limit dropped',
      'any reply opens it',
    ])
  })
})

describe('asking for a draft', () => {
  // the model is a paid service, so its answers are scripted here
  const scripted = (...replies: string[]) => {
    const asked: Message[][] = []
    const ask = async (messages: Message[]) => {
      asked.push([...messages])
      return replies[asked.length - 1]!
    }
    return { ask, asked }
  }
  const json = JSON.stringify(right)

  it('sends the current rules and the page, and reads JSON inside other text', async () => {
    const { ask, asked } = scripted('Here it is:\n```json\n' + json + '\n```')
    expect(await draftRule(route, text, ask)).toEqual({ draft: right, problems: [], tries: 1 })
    expect(asked[0]!.at(-1)!.content).toContain('"wait":"8 weeks"')
    expect(asked[0]!.at(-1)!.content).toContain(quote)
  })

  it('sends the problems back and takes the corrected draft', async () => {
    const wrong = json.replace('6 weeks', '7 weeks')
    const { ask, asked } = scripted('no idea', wrong, json)
    expect(await draftRule(route, text, ask)).toEqual({ draft: right, problems: [], tries: 3 })
    expect(asked[1]!.at(-1)!.content).toContain('not valid JSON')
    expect(asked[2]!.at(-1)!.content).toContain('No quote contains "7 weeks".')
  })

  it('gives up after three tries and says what is still wrong', async () => {
    const wrong = json.replace('6 weeks', '7 weeks')
    const { ask, asked } = scripted(wrong, wrong, wrong, json)
    const result = await draftRule(route, text, ask)
    expect(result.problems).toEqual(['No quote contains "7 weeks".'])
    expect(asked).toHaveLength(3)
  })

  it('refuses fields the rules do not have, and quotes long enough to hide in', async () => {
    const extra = json.replace('"opensOn"', '"approved":true,"opensOn"')
    const long = JSON.stringify({ ...right, quotes: [text.repeat(2)] })
    for (const answer of [extra, long]) {
      const { ask } = scripted(answer, answer, answer)
      const result = await draftRule(route, text, ask)
      expect(result.draft).toBeUndefined()
      expect(result.problems[0]).toMatch(/approved|400/)
    }
  })
})
