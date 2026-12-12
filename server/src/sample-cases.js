// The cases behind "Try it with a sample account". Dates count back from the day the account
// opens, so each case is always at the same point on its ladder: one bank complaint ready for the
// RBI Ombudsman, one with ten days left, a missed refund promise, an insurer's partial decision,
// an airline that hasn't replied, and one case already resolved.
export function sampleCases(today) {
  const midnight = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  const ago = (days) => new Date(midnight - days * 86_400_000)

  return [
    {
      title: 'UPI payment debited twice',
      company: 'Kestrel Bank',
      sector: 'banking',
      description:
        'A ₹2,480 UPI payment to a pharmacy was debited twice. The pharmacy received one payment.',
      desiredOutcome: 'refund',
      amountInr: 2480,
      causeDate: ago(42),
      bankWaitDays: 30,
      events: [
        {
          type: 'filed',
          level: 'company',
          channel: 'chat',
          date: ago(40),
          reference: 'KB-UPI-558213',
        },
        {
          type: 'reply',
          level: 'company',
          channel: 'email',
          date: ago(25),
          reference: 'KB-UPI-558213',
          outcome: 'rejected',
          note: 'The bank says the second debit was a successful payment and closed the ticket.',
        },
      ],
    },
    {
      title: 'Card charged after cancelling a subscription',
      company: 'Kestrel Bank',
      sector: 'banking',
      description:
        'A streaming plan was cancelled in July, and the card was charged ₹899 again in August. The bank has not replied to the dispute.',
      desiredOutcome: 'refund',
      amountInr: 899,
      causeDate: ago(112),
      bankWaitDays: 30,
      events: [
        {
          type: 'filed',
          level: 'company',
          channel: 'portal',
          date: ago(110),
          reference: 'KB-DSP-20931',
        },
      ],
    },
    {
      title: 'Return picked up, refund never arrived',
      company: 'Shopwala',
      sector: 'ecommerce',
      description:
        'Returned a pair of headphones. The courier collected them, and the order page still shows the refund as processing.',
      desiredOutcome: 'refund',
      amountInr: 3299,
      causeDate: ago(39),
      events: [
        {
          type: 'filed',
          level: 'company',
          channel: 'portal',
          date: ago(38),
          reference: 'SW-RTN-90417',
        },
        {
          type: 'promise',
          level: 'company',
          channel: 'chat',
          date: ago(33),
          reference: 'SW-RTN-90417',
          promisedBy: ago(23),
          note: 'The agent promised the refund within 7 working days.',
        },
        {
          type: 'follow_up',
          level: 'company',
          channel: 'email',
          date: ago(19),
          reference: 'SW-RTN-90417',
          note: 'Asked for the refund reference number.',
        },
      ],
    },
    {
      title: 'Hospital claim cut by ₹18,400',
      company: 'Meridian General Insurance',
      sector: 'insurance',
      description:
        'A cashless claim for a two-night stay. The insurer deducted room rent and consumables without naming the policy clause.',
      desiredOutcome: 'refund',
      amountInr: 18400,
      causeDate: ago(95),
      events: [
        {
          type: 'filed',
          level: 'company',
          channel: 'email',
          date: ago(88),
          reference: 'MGI/CLM/2026/77120',
        },
        {
          type: 'reply',
          level: 'company',
          channel: 'letter',
          date: ago(65),
          reference: 'MGI/GRV/31877',
          outcome: 'partial',
          note: 'The grievance cell restored ₹2,100 and upheld the rest.',
        },
      ],
    },
    {
      title: 'Cancelled flight refunded as a credit shell',
      company: 'Skylark Air',
      sector: 'airline',
      description:
        'The airline cancelled a Bengaluru to Delhi flight. I asked for a refund to my card and got a credit shell.',
      desiredOutcome: 'refund',
      amountInr: 7650,
      causeDate: ago(20),
      events: [
        {
          type: 'filed',
          level: 'company',
          channel: 'email',
          date: ago(17),
          reference: 'SKY-CS-4410',
        },
      ],
    },
    {
      title: 'Broadband billed after cancellation',
      company: 'Netlink Fibre',
      sector: 'other',
      description: 'The plan was cancelled and the next month was still billed.',
      desiredOutcome: 'refund',
      amountInr: 1499,
      status: 'resolved',
      amountRecoveredInr: 1499,
      events: [
        { type: 'filed', level: 'company', channel: 'phone', date: ago(99), reference: 'NF-55120' },
        {
          type: 'reply',
          level: 'company',
          channel: 'email',
          date: ago(84),
          reference: 'NF-55120',
          outcome: 'accepted',
          note: 'Refund credited to the original card.',
        },
      ],
    },
  ]
}
