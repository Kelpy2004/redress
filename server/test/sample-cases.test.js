import { expect, it } from 'vitest'
import { nextStep } from '../src/escalation/rules.js'
import { sampleCases } from '../src/sample-cases.js'

const today = new Date('2026-12-12T09:30:00Z')
const steps = Object.fromEntries(
  sampleCases(today).map((c) => [c.title, nextStep({ status: 'open', ...c }, today)]),
)

it('dates the sample cases from the day the account opens, so their ladders are always live', () => {
  expect(steps['UPI payment debited twice']).toMatchObject({
    ready: true,
    deadline: '2027-03-02',
    deadlineFor: 'RBI Ombudsman',
    daysLeft: 80,
  })
  expect(steps['Card charged after cancelling a subscription']).toMatchObject({
    ready: true,
    deadline: '2026-12-22',
    daysLeft: 10,
  })
  expect(steps['Return picked up, refund never arrived'].brokenPromise).toBe('2026-11-19')
  expect(steps['Broadband billed after cancellation'].title).toBe('Case closed')
})
