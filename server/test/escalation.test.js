import { expect, it } from 'vitest'
import { actionFor, nextStep } from '../src/escalation/rules.js'

const filed = { type: 'filed', level: 'company', date: '2026-12-01' }
const step = (sector, today, extra = {}, events = [filed]) =>
  nextStep({ sector, status: 'open', events, ...extra }, new Date(today))

it.each([
  ['2026-12-30', false],
  ['2026-12-31', true],
])('checks the fallback on %s', (today, ready) => {
  expect(step('other', today)).toMatchObject({ opens: '2026-12-31', ready, deadline: null })
})
it('uses the later bank communication for the 90-day filing window', () => {
  expect(
    step('banking', '2027-01-05', { bankWaitDays: 30 }, [
      filed,
      { type: 'reply', level: 'company', outcome: 'rejected', date: '2027-01-03' },
    ]),
  ).toMatchObject({ opens: '2027-01-03', deadline: '2027-04-03', ready: true })
})
it('uses a confirmed longer payment timeline and withholds dates until confirmed', () => {
  expect(step('banking', '2026-12-10')).toMatchObject({ opens: null, deadline: null })
  expect(step('banking', '2027-01-14', { bankWaitDays: 45 })).toMatchObject({
    opens: '2027-01-15',
    deadline: '2027-04-15',
    ready: false,
  })
})
it('clamps a calendar month at leap-year February for an unanswered insurance representation', () => {
  expect(step('insurance', '2024-02-29', {}, [{ ...filed, date: '2024-01-31' }])).toMatchObject({
    opens: '2024-02-29',
    deadline: '2025-02-28',
  })
})
it('uses the reply for a rejected insurance claim', () => {
  expect(
    step('insurance', '2026-12-10', {}, [
      filed,
      { type: 'reply', level: 'company', outcome: 'rejected', date: '2026-12-08' },
    ]),
  ).toMatchObject({ opens: '2026-12-08', deadline: '2027-12-08' })
})
it('distinguishes the ecommerce resolution target from commission limitation', () => {
  expect(step('ecommerce', '2027-01-02', { causeDate: '2026-11-04' })).toMatchObject({
    opens: '2027-01-01',
    deadline: '2028-11-04',
  })
})
it('leaves a category-specific airline timeline open for confirmation', () => {
  expect(step('airline', '2026-12-02')).toMatchObject({ opens: null, deadline: null, ready: false })
})
it('uses the latest escalation level, ignores future contacts and stops on closure', () => {
  const events = [
    filed,
    { type: 'escalated', level: 'helpline', date: '2026-12-04' },
    { type: 'escalated', level: 'commission', date: '2026-12-20' },
  ]
  expect(step('other', '2026-12-10', {}, events).level).toBe('helpline')
  expect(step('other', '2026-12-10', { status: 'resolved' }).ready).toBe(false)
})
it('lays out the banking ladder from the bank to the ombudsman to the commission', () => {
  const rejected = { type: 'reply', level: 'company', outcome: 'rejected', date: '2027-01-03' }
  expect(
    step('banking', '2027-01-05', { bankWaitDays: 30, causeDate: '2026-11-28' }, [filed, rejected])
      .ladder,
  ).toEqual([
    {
      level: 'company',
      name: 'Company',
      opens: '2026-12-01',
      closes: null,
      source: null,
      portal: null,
    },
    {
      level: 'ombudsman',
      name: 'RBI Ombudsman',
      opens: '2027-01-03',
      closes: '2027-04-03',
      source: 'https://rbi.org.in/Scripts/FAQDisplay.aspx?Id=153',
      portal: 'https://cms.rbi.org.in/',
    },
    {
      level: 'commission',
      name: 'Consumer commission',
      opens: null,
      closes: '2028-11-28',
      source:
        'https://consumerhelpline.gov.in/public/knowledgebasedetails/Consumer%20Protection%20Act%202019',
      portal: 'https://e-jagriti.gov.in/',
    },
  ])
})
it('points the next step at the portal of the next level up', () => {
  expect(step('insurance', '2026-12-10').portal).toBe('https://cioins.co.in/Complaint/Online')
  const escalated = { type: 'escalated', level: 'ombudsman', date: '2027-01-05' }
  expect(
    step('insurance', '2027-01-06', { causeDate: '2026-11-28' }, [filed, escalated]),
  ).toMatchObject({
    level: 'ombudsman',
    portal: 'https://e-jagriti.gov.in/',
    deadline: '2028-11-28',
    deadlineFor: 'Consumer commission',
  })
})
it('reports a promise as broken only after its date has passed', () => {
  const promise = {
    type: 'promise',
    level: 'company',
    date: '2026-12-03',
    promisedBy: '2026-12-08',
  }
  expect(step('other', '2026-12-08', {}, [filed, promise]).brokenPromise).toBeNull()
  expect(step('other', '2026-12-09', {}, [filed, promise]).brokenPromise).toBe('2026-12-08')
})
it.each([
  ['2026-12-30', false],
  ['2026-12-31', true],
])('opens the RBI Ombudsman the day the response period ends (%s)', (today, ready) => {
  expect(step('banking', today, { bankWaitDays: 30 })).toMatchObject({
    opens: '2026-12-31',
    deadline: '2027-03-31',
    ready,
  })
})
it('closes the RBI Ombudsman route when the bank accepts the complaint', () => {
  const accepted = { type: 'reply', level: 'company', outcome: 'accepted', date: '2026-12-10' }
  expect(step('banking', '2026-12-15', { bankWaitDays: 30 }, [filed, accepted])).toMatchObject({
    opens: null,
    ready: false,
  })
})
it.each([
  ['2027-03-31', true],
  ['2027-04-01', false],
])('keeps the RBI filing window open through its last day (%s)', (today, ready) => {
  expect(step('banking', today, { bankWaitDays: 30 })).toMatchObject({
    deadline: '2027-03-31',
    ready,
  })
})
it.each([
  [{ causeDate: '2026-11-28' }, '2028-11-28'],
  [{}, null],
])('does not start the insurance clock from a phone complaint (%j)', (extra, deadline) => {
  expect(step('insurance', '2027-01-05', extra, [{ ...filed, channel: 'phone' }])).toMatchObject({
    opens: null,
    ready: false,
    deadline,
  })
})
it('closes the Insurance Ombudsman route after an accepted decision', () => {
  const accepted = { type: 'reply', level: 'company', outcome: 'accepted', date: '2026-12-08' }
  expect(step('insurance', '2026-12-10', {}, [filed, accepted])).toMatchObject({
    opens: null,
    ready: false,
    deadline: null,
  })
})
it.each([
  ['2027-01-31', '2027-02-28'],
  ['2028-01-31', '2028-02-29'],
])('clamps the grievance officer month for a complaint received %s', (received, opens) => {
  expect(step('ecommerce', opens, {}, [{ ...filed, date: received }])).toMatchObject({
    opens,
    ready: true,
  })
})
it('opens AirSewa on a rejected reply with the commission limit as the deadline', () => {
  const rejected = { type: 'reply', level: 'company', outcome: 'rejected', date: '2026-12-05' }
  expect(
    step('airline', '2026-12-06', { causeDate: '2026-11-28' }, [filed, rejected]),
  ).toMatchObject({
    opens: '2026-12-05',
    ready: true,
    deadline: '2028-11-28',
    deadlineFor: 'Consumer commission',
  })
})
it('clamps the two-year commission limit from 29 February to 28 February', () => {
  const next = step('other', '2026-12-10', { causeDate: '2024-02-29' })
  expect(next.ladder[2].closes).toBe('2026-02-28')
  expect(next.deadline).toBe('2026-02-28')
})

const overdue = {
  type: 'promise',
  level: 'company',
  date: '2026-12-05',
  promisedBy: '2026-12-15',
}
const action = (today, events) =>
  actionFor({ sector: 'banking', status: 'open', bankWaitDays: 30, events }, new Date(today))

it.each([
  ['2027-03-20', [filed, overdue], 'Filing window closing', '2027-03-31', 0],
  ['2027-01-05', [filed, overdue], 'Promise overdue', '2026-12-15', 1],
  ['2027-01-05', [filed], 'Follow-up available', '2026-12-31', 2],
])('ranks the action on %s by urgency', (today, events, reason, date, priority) => {
  expect(action(today, events)).toEqual({ reason, date, priority })
})
it.each([
  ['2027-03-17', 'Filing window closing', '2027-03-31', 0],
  ['2027-03-16', 'Follow-up available', '2026-12-31', 2],
])('flags the filing window only within 14 days (%s)', (today, reason, date, priority) => {
  expect(action(today, [filed])).toEqual({ reason, date, priority })
})
it('lets a newer promise that is still due replace an older broken one', () => {
  const broken = {
    type: 'promise',
    level: 'company',
    date: '2026-12-03',
    promisedBy: '2026-12-08',
  }
  const renewed = {
    type: 'promise',
    level: 'company',
    date: '2026-12-10',
    promisedBy: '2026-12-20',
  }
  expect(step('other', '2026-12-12', {}, [filed, broken, renewed]).brokenPromise).toBeNull()
})
it.each(['helpline', 'ombudsman', 'commission'])(
  'ignores the company’s missed promise once the case is escalated to %s',
  (level) => {
    const missed = {
      type: 'promise',
      level: 'company',
      date: '2026-12-03',
      promisedBy: '2026-12-08',
    }
    const escalated = { type: 'escalated', level, date: '2026-12-10' }
    const events = [filed, missed, escalated]
    expect(step('other', '2026-12-12', {}, events).brokenPromise).toBeNull()
    expect(
      actionFor({ sector: 'other', status: 'open', events }, new Date('2026-12-12')),
    ).toBeNull()
  },
)
