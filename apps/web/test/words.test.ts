import { packRoutes } from '@redress/rules/packs'
import { describe, expect, it } from 'vitest'
import {
  displayDate,
  displayMoney,
  named,
  readDeviceId,
  readMoney,
  ruleInWords,
} from '../src/words.ts'

const latestRule = (id: string) => packRoutes.find((route) => route.id === id)!.rules.at(-1)!

describe('a rule in words', () => {
  it.each([
    [
      'gb-telecom-adr',
      'Opens 6 weeks after you complain, or when the company sends its final response.',
      'Closes 12 months after that response.',
    ],
    [
      'gb-financial-ombudsman',
      'Opens 8 weeks after you complain, or when the company sends its final response.',
      'Closes 6 months after that response. Closes 6 years after the problem, unless you complained to the company in time.',
    ],
    [
      'in-insurance-ombudsman',
      'Opens 1 month after you complain in writing, or when the company says no.',
      'Closes 1 year after it opens.',
    ],
    [
      'in-rbi-ombudsman',
      "Opens when the company's own time to answer is over, or when the company says no.",
      "Closes 90 days after the company's time runs out or after your last contact with it, whichever is later.",
    ],
    ['in-airsewa', 'Opens when the company says no.', 'No closing date in the rule.'],
    ['in-helpline', 'Opens 30 days after you complain.', 'No closing date in the rule.'],
    ['us-cfpb', 'Open at any time.', 'No closing date in the rule.'],
    ['in-consumer-commission', 'Open at any time.', 'Closes 24 months after the problem.'],
  ])('reads well for %s', (id, opens, closes) => {
    expect(ruleInWords(latestRule(id))).toEqual({ opens, closes })
  })

  it('has words for every rule in every pack', () => {
    for (const { rules } of packRoutes) {
      for (const rule of rules) {
        const { opens, closes } = ruleInWords(rule)
        expect(`${opens} ${closes}`).not.toContain('undefined')
      }
    }
  })
})

it('puts "the" only before names that need it', () => {
  expect(named('Energy Ombudsman')).toBe('the Energy Ombudsman')
  expect(named('Consumer commission')).toBe('the consumer commission')
  expect(named('AirSewa')).toBe('AirSewa')
  expect(named('AviationADR or CEDR')).toBe('AviationADR or CEDR')
})

it('writes a date the same way for everyone, because 04/08 is two different days', () => {
  expect(displayDate('2026-04-08')).toBe('8 April 2026')
})

describe('money', () => {
  it('is kept in the smallest unit of its currency', () => {
    expect(readMoney('1,250.50', 'EUR')).toBe(125050)
    expect(readMoney('4000', 'INR')).toBe(400000)
    expect(readMoney('1.10', 'GBP')).toBe(110)
    expect(displayMoney(125050, 'EUR')).toBe('€1,250.50')
    expect(displayMoney(400000, 'INR')).toBe('₹4,000')
  })

  it.each(['12,50', '1.234', 'about 40', '-5', ''])('is not guessed from "%s"', (text) => {
    expect(readMoney(text, 'EUR')).toBeNull()
  })
})

describe('a device id typed from another screen', () => {
  it('is read with capitals and with gaps between the groups', () => {
    const typed = 'A1B2 c3d4 e5f6 0718-293a 4b5c 6d7e 8f90 '
    expect(readDeviceId(typed)).toBe('a1b2c3d4e5f60718293a4b5c6d7e8f90')
  })

  it('is refused when a character is missing or is not in any id', () => {
    expect(() => readDeviceId('a1b2c3d4e5f60718293a4b5c6d7e8f9')).toThrow('32 characters')
    expect(() => readDeviceId('a1b2c3d4e5f60718293a4b5c6d7e8f9o')).toThrow('32 characters')
  })
})
