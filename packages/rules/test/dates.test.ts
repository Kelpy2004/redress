import { expect, it } from 'vitest'
import { addPeriod } from '../src/dates.ts'

it.each([
  ['2026-12-01', '30 days', '2026-12-31'],
  ['2026-04-08', '6 weeks', '2026-05-20'],
  ['2027-01-31', '1 month', '2027-02-28'],
  ['2028-01-31', '1 month', '2028-02-29'],
  ['2024-02-29', '2 years', '2026-02-28'],
])('adds to %s a period of %s', (date, period, expected) => {
  expect(addPeriod(date, period)).toBe(expected)
})

it('skips weekends when counting business days', () => {
  // friday 6 march 2026, then mon 9, tue 10, wed 11
  expect(addPeriod('2026-03-06', '3 business days')).toBe('2026-03-11')
})

it('skips public holidays when counting business days', () => {
  // good friday 3 april and easter monday 6 april 2026
  const easter = ['2026-04-03', '2026-04-06']
  expect(addPeriod('2026-04-02', '1 business day', easter)).toBe('2026-04-07')
  expect(addPeriod('2026-04-02', '15 business days', easter)).toBe('2026-04-27')
})
