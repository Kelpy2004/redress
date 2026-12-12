import { afterEach, expect, it, vi } from 'vitest'
import { money, todayInIndia } from './case-labels.js'

afterEach(() => vi.useRealTimers())

it('takes today’s date in India, which is a day ahead of UTC before 05:30 IST', () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-12T20:00:00Z'))
  expect(todayInIndia()).toBe('2026-12-13')
  vi.setSystemTime(new Date('2026-12-12T18:29:00Z'))
  expect(todayInIndia()).toBe('2026-12-12')
})

it('shows rupee amounts without paise', () => {
  expect(money(1240.5)).toBe('₹1,241')
  expect(money(150000)).toBe('₹1,50,000')
})
