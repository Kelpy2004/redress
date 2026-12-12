import { describe, expect, it } from 'vitest'
import { currentRung, instruction, ladderLayout, summary, urgency } from './ladder.js'

const ladder = [
  { level: 'company', name: 'Company', opens: '2026-12-01', closes: null },
  {
    level: 'ombudsman',
    name: 'RBI Ombudsman',
    opens: '2026-12-31',
    closes: '2027-03-31',
    portal: 'https://cms.rbi.org.in/',
  },
  { level: 'commission', name: 'Consumer commission', opens: null, closes: '2028-11-28' },
]
const waiting = {
  level: 'company',
  title: 'Review RBI Ombudsman eligibility',
  basis: 'Confirm the response period.',
  opens: '2026-12-31',
  deadline: '2027-03-31',
  deadlineFor: 'RBI Ombudsman',
  daysLeft: 109,
  ready: false,
  brokenPromise: null,
  ladder,
}
const ready = { ...waiting, ready: true, daysLeft: 41 }

describe('instruction', () => {
  it('tells the user they can escalate now, with the days left', () => {
    expect(instruction(ready)).toEqual({
      headline: 'You can escalate to the RBI Ombudsman now.',
      detail: 'Last day for the RBI Ombudsman: 31 Mar 2027, 41 days from today.',
    })
  })

  it('tells the user how long the company still has', () => {
    expect(instruction(waiting).headline).toBe(
      'Give the company until 31 Dec 2026, then escalate to the RBI Ombudsman.',
    )
  })

  it('says when the filing window has passed', () => {
    expect(instruction({ ...ready, daysLeft: -3 })).toEqual({
      headline: 'The last day for the RBI Ombudsman was 31 Mar 2027.',
      detail: 'Confirm the response period.',
    })
  })

  it('falls back to the rule’s own title when no date can be worked out', () => {
    expect(instruction({ ...waiting, opens: null, deadline: null, daysLeft: null })).toEqual({
      headline: 'Review RBI Ombudsman eligibility',
      detail: 'Confirm the response period.',
    })
    expect(instruction({ ...waiting, ladder: [], title: 'Case closed', basis: '' }).headline).toBe(
      'Case closed',
    )
  })

  it('counts the last day as today', () => {
    expect(instruction({ ...ready, daysLeft: 0 }).detail).toBe(
      'Last day for the RBI Ombudsman: 31 Mar 2027, today.',
    )
  })
})

describe('summary', () => {
  it('names the most pressing fact first, as the dashboard ranks them', () => {
    expect(summary({ ...ready, daysLeft: 9, brokenPromise: '2026-12-08' })).toBe(
      'RBI Ombudsman closes in 9 days',
    )
    expect(summary({ ...waiting, brokenPromise: '2026-12-08' })).toBe('Promise missed 8 Dec 2026')
    expect(summary(ready)).toBe('RBI Ombudsman open now')
    expect(summary(waiting)).toBe('RBI Ombudsman opens 31 Dec 2026')
  })
})

describe('currentRung', () => {
  it('places a case on the rung its level names', () => {
    expect(currentRung({ level: 'company' })).toBe(0)
    expect(currentRung({ level: 'ombudsman' })).toBe(1)
    expect(currentRung({ level: 'commission' })).toBe(2)
  })
})

describe('urgency', () => {
  it('is due when two weeks or less are left or a promise was broken', () => {
    expect(urgency({ ...ready, daysLeft: 14 })).toBe('due')
    expect(urgency({ ...waiting, brokenPromise: '2026-12-08' })).toBe('due')
  })

  it('is open when the next level can be used, and quiet otherwise', () => {
    expect(urgency(ready)).toBe('open')
    expect(urgency(waiting)).toBe(null)
    expect(urgency({ ...ready, ladder: [] })).toBe(null)
  })
})

describe('ladderLayout', () => {
  const layout = ladderLayout(waiting, '2026-12-12')

  it('marks each rung relative to the case’s current level', () => {
    expect(layout.rungs.map((r) => r.state)).toEqual(['current', 'waiting', 'later'])
    expect(ladderLayout(ready, '2026-12-12').rungs[1].state).toBe('open')
    expect(ladderLayout({ ...ready, daysLeft: 5 }, '2027-03-26').rungs[1].state).toBe('due')
    expect(
      ladderLayout({ ...waiting, level: 'ombudsman' }, '2026-12-12').rungs.map((r) => r.state),
    ).toEqual(['passed', 'current', 'waiting'])
  })

  it('places today inside the company’s turn and before the ombudsman opens', () => {
    const [company, ombudsman] = layout.rungs
    expect(company.from).toBeLessThan(layout.today)
    expect(layout.today).toBeLessThan(company.to)
    expect(company.to).toBe(ombudsman.from)
    expect(ombudsman.to).toBeLessThan(100)
  })

  it('cuts off a window that ends past the axis and fades one with no end', () => {
    expect(layout.rungs[2]).toMatchObject({ to: 100, clipped: true, fade: false })
    const open = ladderLayout(
      { ...waiting, ladder: [ladder[0], { ...ladder[1], closes: null }, ladder[2]] },
      '2026-12-12',
    )
    expect(open.rungs[1]).toMatchObject({ to: 100, fade: true })
  })

  it('leaves out the bar of a rung whose opening date is unknown', () => {
    const unknown = ladderLayout(
      { ...waiting, ladder: [ladder[0], { ...ladder[1], opens: null, closes: null }, ladder[2]] },
      '2026-12-12',
    )
    expect(unknown.rungs[1].from).toBe(null)
  })

  it('labels the months on the axis, with the year where it changes', () => {
    expect(layout.ticks.map((t) => t.label)).toEqual(['Dec 2026', 'Jan 2027', 'Feb', 'Mar', 'Apr'])
  })

  it('pins a broken promise on the axis', () => {
    const pinned = ladderLayout({ ...waiting, brokenPromise: '2026-12-08' }, '2026-12-12')
    expect(pinned.promise).toBeGreaterThan(pinned.rungs[0].from)
    expect(pinned.promise).toBeLessThan(pinned.today)
  })
})
