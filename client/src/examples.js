const rbi = {
  level: 'ombudsman',
  name: 'RBI Ombudsman',
  opens: '2026-12-04',
  closes: '2027-03-04',
  portal: 'https://cms.rbi.org.in/',
  source: 'https://rbi.org.in/Scripts/FAQDisplay.aspx?Id=153',
}
const helpline = {
  level: 'helpline',
  name: 'National Consumer Helpline',
  opens: '2026-11-02',
  closes: null,
  portal: 'https://consumerhelpline.gov.in/',
  source:
    'https://consumeraffairs.gov.in/public/upload/files/E%20Commerce%20Amendment%20Rules%202026_1789128659.pdf',
}
const commission = (closes) => ({
  level: 'commission',
  name: 'Consumer commission',
  opens: null,
  closes,
  portal: 'https://e-jagriti.gov.in/',
})
const later = {
  level: 'company',
  ready: false,
  opens: null,
  brokenPromise: null,
  title: 'Review consumer commission eligibility',
  basis: 'Check the cause of action and prior proceedings before filing.',
  deadlineFor: 'Consumer commission',
}

// Dates worked out by hand with the same rules the server uses, so each frame is what Redress
// would show on that day.
export const examples = {
  Banking: {
    title: 'Card charged twice for one order',
    ladder: [
      { level: 'company', name: 'Company', opens: '2026-11-04', closes: null },
      rbi,
      commission('2028-11-03'),
    ],
    base: {
      level: 'company',
      title: 'Review RBI Ombudsman eligibility',
      basis: 'The bank had a confirmed 30-day response period.',
      opens: '2026-12-04',
      deadline: '2027-03-04',
      deadlineFor: 'RBI Ombudsman',
      ready: false,
      brokenPromise: null,
    },
    frames: [
      {
        today: '2026-11-04',
        event: 'Complaint filed',
        note: 'The bank logs ticket BK-1084.',
        daysLeft: 120,
      },
      {
        today: '2026-11-10',
        event: 'Refund promised',
        note: 'On the phone, the bank promises the money back by 19 Nov.',
        daysLeft: 114,
      },
      {
        today: '2026-12-05',
        event: 'Promise missed',
        note: 'No refund and no written reply. The 30 days are up.',
        daysLeft: 89,
        ready: true,
        brokenPromise: '2026-11-19',
      },
      {
        ...later,
        today: '2026-12-08',
        event: 'Escalated to the RBI Ombudsman',
        note: 'Filed on the RBI portal with the timeline from the case file.',
        level: 'ombudsman',
        deadline: '2028-11-03',
        daysLeft: 696,
      },
    ],
  },
  'Online shopping': {
    title: 'Delivery fee charged twice',
    ladder: [
      { level: 'company', name: 'Company', opens: '2026-10-02', closes: null },
      helpline,
      commission('2028-10-01'),
    ],
    base: {
      level: 'company',
      title: 'Follow up with the grievance officer',
      basis: 'The grievance officer has one calendar month to redress the complaint.',
      opens: '2026-11-02',
      deadline: '2028-10-01',
      deadlineFor: 'Consumer commission',
      ready: false,
      brokenPromise: null,
    },
    frames: [
      {
        today: '2026-10-02',
        event: 'Complaint filed',
        note: 'Two delivery fees on one order. The grievance officer must acknowledge within 48 hours.',
        daysLeft: 730,
      },
      {
        today: '2026-10-13',
        event: 'Refund promised',
        note: 'Support promises the extra ₹850 back by 20 Oct.',
        daysLeft: 719,
      },
      {
        today: '2026-11-03',
        event: 'A month without redress',
        note: 'The refund never came, and the grievance officer’s month is up.',
        daysLeft: 698,
        ready: true,
        brokenPromise: '2026-10-20',
      },
      {
        ...later,
        today: '2026-11-04',
        event: 'Escalated to the Helpline',
        note: 'Docket opened with the National Consumer Helpline, citing the ticket and the missed date.',
        level: 'helpline',
        deadline: '2028-10-01',
        daysLeft: 697,
      },
    ],
  },
}

export function exampleStep(sector, index) {
  const { ladder, base, frames } = examples[sector]
  const { today, ...frame } = frames[index]
  return { today, step: { ...base, ...frame, ladder } }
}
