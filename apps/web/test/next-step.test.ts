import { packs } from '@redress/rules/packs'
import { describe, expect, it } from 'vitest'
import { type Complaint, type Contact, routesOf } from '../src/complaint.ts'
import { nextStep } from '../src/next-step.ts'

const contact = (fields: Partial<Contact>): Contact => ({
  id: 'c',
  level: 'company',
  type: 'filed',
  date: '2026-06-01',
  channel: 'email',
  by: 'me',
  ...fields,
})
const british: Complaint = {
  title: 'Overcharged',
  company: 'Northwind Energy',
  country: 'GB',
  companyCountry: 'GB',
  sector: 'energy',
  currency: 'GBP',
  contacts: [contact({})],
  names: {},
}
const stepOn = (today: string, changes: Partial<Complaint> = {}) => {
  const complaint = { ...british, ...changes }
  return nextStep(complaint, routesOf(complaint, today, packs), today)
}
const final = contact({ type: 'reply', date: '2026-06-20', outcome: 'rejected', final: true })

describe('the next step', () => {
  it('starts with the company', () => {
    expect(stepOn('2026-06-10', { contacts: [] })).toEqual({
      tone: 'start',
      headline: 'Complain to Northwind Energy first.',
      detail: 'Keep the date and the reference number. The other dates are counted from that day.',
    })
  })

  it('waits until the route opens', () => {
    expect(stepOn('2026-06-10')).toEqual({
      tone: 'wait',
      headline: 'Give Northwind Energy until 27 July 2026.',
      detail: 'If it has not solved this by then, you can go to the Energy Ombudsman.',
    })
  })

  it('names the route once it is open', () => {
    expect(stepOn('2026-07-27')).toMatchObject({
      tone: 'open',
      headline: 'You can go to the Energy Ombudsman now.',
      detail:
        'The rule has no closing date yet. It gets one when the company sends its final response.',
    })
    expect(stepOn('2026-07-01', { contacts: [contact({}), final] })).toMatchObject({
      tone: 'open',
      detail: 'Last day: 20 June 2027.',
    })
  })

  it('does not promise a last day the rule never gets', () => {
    const indian = { country: 'IN', companyCountry: 'IN', sector: 'telecom' } as const
    expect(stepOn('2026-07-10', indian).detail).toBe('The rule gives no last day.')
  })

  it('warns in the last 30 days', () => {
    const contacts = [contact({}), final]
    expect(stepOn('2027-06-01', { contacts })).toEqual({
      tone: 'due',
      headline: 'File with the Energy Ombudsman by 20 June 2027.',
      detail: '19 days left.',
    })
    expect(stepOn('2027-06-19', { contacts }).detail).toBe('1 day left.')
    expect(stepOn('2027-06-20', { contacts }).detail).toBe('Today is the last day.')
  })

  it('says so when the last day has passed', () => {
    expect(stepOn('2027-06-21', { contacts: [contact({}), final] })).toEqual({
      tone: 'late',
      headline: 'The last day for the Energy Ombudsman was 20 June 2027.',
      detail:
        'Some schemes still accept a late complaint for a good reason. Ask before you give up.',
    })
  })

  it('stops counting once you have filed, or the company has accepted', () => {
    const filed = contact({ level: 'gb-energy-ombudsman', date: '2026-08-01' })
    expect(stepOn('2026-08-02', { contacts: [contact({}), filed] })).toEqual({
      tone: 'filed',
      headline: 'You filed with the Energy Ombudsman on 1 August 2026.',
      detail: 'Add its answer here when it comes.',
    })
    const accepted = contact({
      type: 'reply',
      date: '2026-06-20',
      outcome: 'accepted',
      final: true,
    })
    expect(stepOn('2026-07-01', { contacts: [contact({}), accepted] })).toMatchObject({
      tone: 'done',
      headline: 'Northwind Energy accepted your complaint.',
    })
  })

  it('asks for the one fact that is missing', () => {
    const indian = {
      country: 'IN',
      companyCountry: 'IN',
      sector: 'banking',
      company: 'Star Bank',
    } as const
    expect(stepOn('2026-06-10', indian)).toEqual({
      tone: 'ask',
      headline: 'Find out how many days Star Bank has to answer.',
      detail: 'Then Redress can work out when the RBI Ombudsman opens.',
    })
    expect(stepOn('2026-06-10', { ...indian, responseDays: 30 })).toMatchObject({ tone: 'wait' })
  })

  it('offers a route that is always open when there is nothing to wait for', () => {
    const american = { country: 'US', companyCountry: 'US', sector: 'banking' } as const
    expect(stepOn('2026-06-10', american)).toMatchObject({
      tone: 'open',
      headline: 'You can go to the Consumer Financial Protection Bureau now.',
      detail: 'It is open at any time.',
    })
  })

  it('admits when there is no route yet', () => {
    expect(stepOn('2026-06-10', { country: 'US', companyCountry: 'US' })).toMatchObject({
      tone: 'none',
      headline: 'Redress has no route for this yet.',
    })
  })
})
