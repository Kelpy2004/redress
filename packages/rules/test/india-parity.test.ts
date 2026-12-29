import * as fc from 'fast-check'
import { expect, it } from 'vitest'
// @ts-expect-error the live engine is plain JavaScript
import { nextStep } from '../../../server/src/escalation/rules.js'
import { packs } from '../src/packs.ts'
import { factsFrom, routesFor, type Contact, type Facts } from '../src/routes.ts'

const today = '2025-02-10'
// a short range, so contacts often share a day
const date = fc
  .integer({ min: 0, max: 420 })
  .map((days) => Temporal.PlainDate.from('2024-01-01').add({ days }).toString())

const contact = fc.record(
  {
    type: fc.constantFrom('filed', 'reply', 'promise', 'follow_up'),
    level: fc.constant('company'),
    date,
    channel: fc.constantFrom('email', 'phone', 'portal'),
    outcome: fc.constantFrom('rejected' as const, 'partial' as const, 'accepted' as const),
  },
  { requiredKeys: ['type', 'level', 'date', 'channel'] },
)

const complaint = fc.record(
  {
    sector: fc.constantFrom('banking', 'insurance', 'ecommerce', 'airline', 'other'),
    events: fc.array(contact, { minLength: 1, maxLength: 8 }),
    causeDate: date,
    bankWaitDays: fc.integer({ min: 30, max: 120 }),
  },
  { requiredKeys: ['sector', 'events'] },
)

it('gives every Indian case the same dates as the live engine', async () => {
  await fc.assert(
    fc.property(complaint, ({ sector, events, causeDate, bankWaitDays }) => {
      const live = nextStep({ sector, events, causeDate, bankWaitDays }, new Date(today))
      fc.pre(live.ladder.length > 0)

      const facts = {
        country: 'IN',
        sector: sector as Facts['sector'],
        cause: causeDate,
        responseDays: bankWaitDays,
        ...factsFrom(events as Contact[], today),
      }
      const dates = ({ name, opens, closes }: Record<string, unknown>) => ({ name, opens, closes })
      expect(routesFor(facts, today, packs).map((r) => dates({ ...r }))).toEqual(
        live.ladder.slice(1).map(dates),
      )
    }),
    { numRuns: 5000 },
  )
})
