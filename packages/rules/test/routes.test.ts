import { describe, expect, it } from 'vitest'
import { packs } from '../src/packs.ts'
import { factsFrom, routesFor, type Contact, type Facts } from '../src/routes.ts'

const route = (id: string, facts: Partial<Facts>, today: string) => {
  const found = routesFor({ country: 'GB', sector: 'banking', ...facts }, today, packs).find(
    (r) => r.id === id,
  )
  if (!found) throw new Error(`${id} is not offered for this case`)
  return found
}

describe('United Kingdom', () => {
  it('opens the Financial Ombudsman 8 weeks after the complaint when the bank stays silent', () => {
    const facts = { complaint: '2026-10-01', cause: '2026-09-20' }
    expect(route('gb-financial-ombudsman', facts, '2026-11-25')).toMatchObject({
      state: 'waiting',
      opens: '2026-11-26',
      closes: null,
    })
    expect(route('gb-financial-ombudsman', facts, '2026-11-26').state).toBe('open')
  })

  it('stays open after 6 years when the bank got the complaint on the last day', () => {
    const facts = { cause: '2020-12-01', complaint: '2026-12-01' }
    expect(route('gb-financial-ombudsman', facts, '2027-01-26')).toMatchObject({
      state: 'open',
      opens: '2027-01-26',
      closes: null,
    })
  })

  it('is closed when the complaint itself came after 6 years', () => {
    const facts = { cause: '2020-12-01', complaint: '2026-12-02' }
    expect(route('gb-financial-ombudsman', facts, '2027-01-27')).toMatchObject({
      state: 'closed',
      closes: '2026-12-01',
    })
  })

  it('opens early on a final response and closes 6 months after it', () => {
    const facts = {
      complaint: '2026-10-01',
      finalReply: { date: '2026-10-15', outcome: 'rejected' as const },
    }
    expect(route('gb-financial-ombudsman', facts, '2026-10-15')).toMatchObject({
      state: 'open',
      opens: '2026-10-15',
      closes: '2027-04-15',
    })
    expect(route('gb-financial-ombudsman', facts, '2027-04-15').state).toBe('open')
    expect(route('gb-financial-ombudsman', facts, '2027-04-16').state).toBe('closed')
  })

  it('does not treat an ordinary rejection as a final response', () => {
    const facts = {
      complaint: '2026-10-01',
      reply: { date: '2026-10-05', outcome: 'rejected' as const },
    }
    expect(route('gb-financial-ombudsman', facts, '2026-10-06')).toMatchObject({
      state: 'waiting',
      opens: '2026-11-26',
    })
  })

  it('counts business days for a payment complaint, over the Christmas bank holidays', () => {
    const facts = { sector: 'payments' as const, complaint: '2026-12-17' }
    // 18, 21-24, 29-31 december, 4-8 january, 11 and 12 january
    expect(route('gb-financial-ombudsman-payments', facts, '2026-12-18').opens).toBe('2027-01-12')
  })

  it.each([
    ['2026-04-07', '2026-06-02'],
    ['2026-04-08', '2026-05-20'],
  ])('uses the telecoms wait in force when the complaint was made (%s)', (complaint, opens) => {
    const facts = { sector: 'telecom' as const, complaint }
    expect(route('gb-telecom-adr', facts, '2026-04-10').opens).toBe(opens)
  })
})

describe('Canada', () => {
  it('opens OBSI only once more than 56 days have passed', () => {
    const facts = { country: 'CA', complaint: '2026-10-01' }
    expect(route('ca-obsi', facts, '2026-11-26').state).toBe('waiting')
    expect(route('ca-obsi', facts, '2026-11-27').state).toBe('open')
  })

  it('closes OBSI 180 days after the final response', () => {
    const facts = {
      country: 'CA',
      complaint: '2026-10-01',
      finalReply: { date: '2026-11-02', outcome: 'partial' as const },
    }
    expect(route('ca-obsi', facts, '2026-11-02').closes).toBe('2027-05-01')
  })
})

describe('Australia and the United States', () => {
  it('uses the earlier of the two AFCA limits', () => {
    const facts = {
      country: 'AU',
      complaint: '2026-10-01',
      cause: '2021-01-10',
      finalReply: { date: '2026-10-20', outcome: 'rejected' as const },
    }
    expect(route('au-afca', facts, '2026-10-20').closes).toBe('2027-01-10')
  })

  it('offers the CFPB before any complaint to the bank', () => {
    expect(route('us-cfpb', { country: 'US' }, '2026-12-28')).toMatchObject({
      state: 'open',
      opens: null,
      closes: null,
      needs: [],
    })
  })
})

describe('European Union', () => {
  const purchase = { country: 'DE', sector: 'ecommerce' as const }
  const ids = (facts: Facts) => routesFor(facts, '2026-12-28', packs).map((r) => r.id)

  it('offers the European Consumer Centre only when the seller is in another member country', () => {
    expect(ids({ ...purchase, companyCountry: 'FR' })).toEqual(['eu-ecc-net'])
    expect(ids({ ...purchase, companyCountry: 'DE' })).toEqual([])
    expect(ids({ ...purchase, companyCountry: 'US' })).toEqual([])
    expect(ids(purchase)).toEqual([])
  })

  it('opens the flight enforcement body after two months without a reply', () => {
    const facts = { country: 'ES', sector: 'airline' as const, complaint: '2026-12-31' }
    expect(route('eu-flight-enforcement', facts, '2027-01-05').opens).toBe('2027-02-28')
  })
})

describe('facts only the person knows', () => {
  it('asks for the first complaint date before it can give any', () => {
    expect(route('gb-financial-ombudsman', {}, '2026-12-28')).toMatchObject({
      state: 'unknown',
      opens: null,
      needs: ['complaint', 'cause'],
    })
  })

  it('asks for the response period on an Indian bank complaint', () => {
    const facts = { country: 'IN', complaint: '2026-12-01' }
    expect(route('in-rbi-ombudsman', facts, '2026-12-28').needs).toEqual(['responseDays'])
    expect(route('in-rbi-ombudsman', { ...facts, responseDays: 30 }, '2026-12-28').needs).toEqual(
      [],
    )
  })

  it('stops offering a route the company has already settled', () => {
    const facts = {
      complaint: '2026-10-01',
      finalReply: { date: '2026-10-15', outcome: 'accepted' as const },
    }
    expect(route('gb-financial-ombudsman', facts, '2026-12-28')).toMatchObject({
      state: 'settled',
      opens: null,
    })
  })
})

describe('reading facts from a contact history', () => {
  const history: Contact[] = [
    { type: 'reply', level: 'company', date: '2026-11-20', outcome: 'rejected', final: true },
    { type: 'filed', level: 'company', date: '2026-10-01', channel: 'phone' },
    { type: 'filed', level: 'company', date: '2026-10-04', channel: 'email' },
    { type: 'reply', level: 'company', date: '2026-10-09', outcome: 'rejected', final: true },
    { type: 'promise', level: 'company', date: '2026-10-12', channel: 'chat' },
  ]

  it('starts the clock at the first complaint and keeps the first final response', () => {
    expect(factsFrom(history, '2026-12-01')).toEqual({
      complaint: '2026-10-01',
      written: '2026-10-04',
      reply: { date: '2026-11-20', outcome: 'rejected' },
      finalReply: { date: '2026-10-09', outcome: 'rejected' },
      lastContact: '2026-11-20',
    })
  })

  it('ignores contacts dated after today', () => {
    expect(factsFrom(history, '2026-10-10')).toMatchObject({
      reply: { date: '2026-10-09', outcome: 'rejected' },
      lastContact: '2026-10-09',
    })
  })
})
