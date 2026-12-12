import { expect, it } from 'vitest'
import { draftEscalation } from './draft.js'

const complaint = {
  title: 'Payment debited twice',
  company: 'Example Bank',
  sector: 'banking',
  description: 'My card was charged twice for one order.',
  desiredOutcome: 'refund',
  amountInr: 1240,
  events: [
    {
      type: 'reply',
      level: 'company',
      channel: 'email',
      date: '2026-11-08T00:00:00.000Z',
      reference: 'BK-1084-R',
      outcome: 'rejected',
      note: 'The bank says the charge is valid.',
    },
    {
      type: 'filed',
      level: 'company',
      channel: 'email',
      date: '2026-11-04T00:00:00.000Z',
      reference: 'BK-1084',
    },
    {
      type: 'promise',
      level: 'company',
      channel: 'phone',
      date: '2026-11-10T00:00:00.000Z',
      promisedBy: '2026-11-20T00:00:00.000Z',
    },
  ],
}
const step = {
  level: 'company',
  brokenPromise: '2026-11-20',
  ladder: [
    { level: 'company', name: 'Company' },
    { level: 'ombudsman', name: 'RBI Ombudsman' },
    { level: 'commission', name: 'Consumer commission' },
  ],
}

it('builds the complaint for the next authority from the case and its timeline', () => {
  expect(draftEscalation(complaint, step)).toBe(
    [
      'To: RBI Ombudsman',
      'Subject: Complaint against Example Bank: Payment debited twice',
      '',
      'I am escalating my complaint against Example Bank, which has not resolved it.',
      '',
      'What happened',
      'My card was charged twice for one order.',
      'Amount in dispute: ₹1,240',
      '',
      'Timeline',
      '4 Nov 2026: Complaint filed by email. Reference BK-1084.',
      '8 Nov 2026: Company reply by email: rejected. Reference BK-1084-R. The bank says the charge is valid.',
      '10 Nov 2026: Promise made by phone. Promised by 20 Nov 2026.',
      '',
      'Example Bank promised to resolve this by 20 Nov 2026 and did not.',
      '',
      'I request the RBI Ombudsman to direct Example Bank to refund ₹1,240.',
      '',
      'Yours faithfully,',
      '[Your name]',
      '[Your phone or email]',
    ].join('\n'),
  )
})

it('signs the complaint with the account holder’s name and email', () => {
  const text = draftEscalation(complaint, step, { name: 'Mira Shah', email: 'mira@example.org' })
  expect(text.split('\n').slice(-3)).toEqual(['Yours faithfully,', 'Mira Shah', 'mira@example.org'])
})

it('addresses the consumer commission once the case is with the ombudsman', () => {
  const text = draftEscalation(
    { ...complaint, desiredOutcome: 'repair', events: [] },
    { ...step, level: 'ombudsman', brokenPromise: null },
  )
  expect(text.split('\n')[0]).toBe('To: Consumer commission')
  expect(text).toContain(
    'I request the consumer commission to direct Example Bank to repair the product.',
  )
  expect(text).not.toContain('promised')
})
