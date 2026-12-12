// A complaint climbs a ladder: the company, then the authority for its sector, then the consumer
// commission. Each sector below works out when its authority opens and closes from the timeline;
// nextStep picks the rung above the case's current level.

const sources = {
  rbi: 'https://rbi.org.in/Scripts/FAQDisplay.aspx?Id=153',
  cio: 'https://www.cioins.co.in/Faqs',
  ecommerce:
    'https://consumeraffairs.gov.in/public/upload/files/E%20Commerce%20Amendment%20Rules%202026_1789128659.pdf',
  air: 'https://civilaviation.gov.in/index.php/grivance',
  helpline: 'https://consumerhelpline.gov.in/',
  commission:
    'https://consumerhelpline.gov.in/public/knowledgebasedetails/Consumer%20Protection%20Act%202019',
}

const dayMs = 86400000
const day = (value) => new Date(value).toISOString().slice(0, 10)
const addDays = (date, days) => day(new Date(date).getTime() + days * dayMs)
const daysBetween = (first, last) => (Date.parse(last) - Date.parse(first)) / dayMs
const unhappy = (reply) => ['partial', 'rejected'].includes(reply?.outcome)

// Calendar months, clamped to the last day: 31 January plus one month is 28 or 29 February.
function addMonths(date, months) {
  const start = new Date(date)
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + months + 1, 0))
  end.setUTCDate(Math.min(start.getUTCDate(), end.getUTCDate()))
  return day(end)
}

const authorities = {
  banking({ received, company, reply }, complaint) {
    // Dates depend on the response period that applies to the payment, which the user confirms.
    const expiry = complaint.bankWaitDays ? addDays(received, complaint.bankWaitDays) : null
    const contact = company.findLast(
      (e) => ['reply', 'promise'].includes(e.type) && day(e.date) >= received,
    )
    const lastContact = contact ? day(contact.date) : received
    let opens = expiry
    if (reply) opens = unhappy(reply) ? day(reply.date) : null
    return {
      level: 'ombudsman',
      name: 'RBI Ombudsman',
      source: sources.rbi,
      portal: 'https://cms.rbi.org.in/',
      title: 'Review RBI Ombudsman eligibility',
      basis:
        'For new filings under the 2026 scheme. Confirm the applicable response period and log the last bank communication. An unsatisfactory decision can open the route earlier.',
      opens,
      closes: expiry ? addDays(lastContact > expiry ? lastContact : expiry, 90) : null,
    }
  },

  insurance({ company, reply }) {
    // The clock runs from the last written representation; a phone call doesn't start it.
    const written = company.findLast((e) => e.type === 'filed' && e.channel !== 'phone')
    const anchor = written ? day(written.date) : null
    const decision = anchor && reply && day(reply.date) >= anchor ? reply : null
    let opens = anchor && addMonths(anchor, 1)
    if (decision) opens = unhappy(decision) ? day(decision.date) : null
    return {
      level: 'ombudsman',
      name: 'Insurance Ombudsman',
      source: sources.cio,
      portal: 'https://cioins.co.in/Complaint/Online',
      title: 'Review Insurance Ombudsman eligibility',
      basis:
        'Use the last written representation and the insurer’s decision. An unanswered representation has a one-month response period. Check the applicable claim and jurisdiction limits.',
      opens,
      closes: opens ? addMonths(opens, 12) : null,
    }
  },

  ecommerce({ received }) {
    return {
      level: 'helpline',
      name: 'National Consumer Helpline',
      source: sources.ecommerce,
      portal: sources.helpline,
      title: 'Follow up with the grievance officer',
      basis:
        'The officer has 48 hours to acknowledge receipt and one calendar month to redress the complaint. You can also contact the National Consumer Helpline.',
      opens: addMonths(received, 1),
      closes: null,
    }
  },

  airline({ reply }) {
    // AirSewa's timeline depends on the grievance category, so only a bad reply gives a date.
    return {
      level: 'airsewa',
      name: 'AirSewa',
      source: sources.air,
      portal: 'https://airsewa.gov.in/',
      title: 'Review the airline’s AirSewa route',
      basis:
        'Escalation depends on dissatisfaction with the nodal officer’s response or expiry of the category-specific time shown in AirSewa.',
      opens: unhappy(reply) ? day(reply.date) : null,
      closes: null,
    }
  },

  other({ received }) {
    return {
      level: 'helpline',
      name: 'National Consumer Helpline',
      source: sources.helpline,
      portal: sources.helpline,
      title: 'Follow up through the National Consumer Helpline',
      basis:
        'Redress suggests following up after 30 days. This is a planning reminder; you can contact the helpline earlier.',
      opens: addDays(received, 30),
      closes: null,
    }
  },
}

function commission(complaint) {
  return {
    level: 'commission',
    name: 'Consumer commission',
    source: sources.commission,
    portal: 'https://e-jagriti.gov.in/',
    title: 'Review consumer commission eligibility',
    basis:
      'Check the cause of action and prior proceedings before filing. The ordinary limitation period is two years; delay may be condoned.',
    opens: null,
    closes: complaint.causeDate ? addMonths(day(complaint.causeDate), 24) : null,
  }
}

function brokenPromise(events, today) {
  const promise = events.findLast((e) => e.type === 'promise' && e.promisedBy)
  return promise && day(promise.promisedBy) < today ? day(promise.promisedBy) : null
}

export function nextStep(complaint, now = new Date()) {
  const today = day(now)
  const events = complaint.events
    .filter((e) => day(e.date) <= today)
    .sort((a, b) => +new Date(a.date) - +new Date(b.date))
  const level = events.findLast((e) => e.type === 'escalated')?.level || 'company'
  const step = {
    level,
    title: '',
    basis: '',
    source: null,
    portal: null,
    opens: null,
    deadline: null,
    deadlineFor: null,
    deadlineSource: null,
    daysLeft: null,
    ready: false,
    brokenPromise: null,
    ladder: [],
  }
  if (['resolved', 'abandoned'].includes(complaint.status)) return { ...step, title: 'Case closed' }

  const company = events.filter((e) => e.level === 'company')
  const filed = company.find((e) => e.type === 'filed')
  if (!filed)
    return {
      ...step,
      title: 'Record the first company complaint',
      basis: 'Add a filed event with the date the company received it.',
    }

  const received = day(filed.date)
  const reply = company.findLast((e) => e.type === 'reply' && day(e.date) >= received)
  const authority = authorities[complaint.sector]({ received, company, reply }, complaint)
  const last = commission(complaint)
  const first = { level: 'company', name: 'Company', opens: received, closes: null, source: null }
  step.ladder = [{ ...first, portal: null }, authority, last].map(
    ({ level, name, opens, closes, source, portal }) => {
      return { level, name, opens, closes, source, portal }
    },
  )
  if (level === 'company') step.brokenPromise = brokenPromise(events, today)

  if (level === 'commission')
    return {
      ...step,
      title: 'Track the commission proceeding',
      basis: 'Record notices and responses in the timeline.',
    }

  const next = level === 'company' ? authority : last
  // When the next level has no filing deadline we can calculate (the helpline, AirSewa, or a bank
  // whose response period isn't confirmed), the commission's limitation is the date that matters.
  const limit = next.closes ? next : last
  return {
    ...step,
    title: next.title,
    basis: next.basis,
    source: next.source,
    portal: next.portal,
    opens: next.opens,
    deadline: limit.closes,
    deadlineFor: limit.closes ? limit.name : null,
    deadlineSource: limit === next ? null : limit.source,
    daysLeft: limit.closes ? daysBetween(today, limit.closes) : null,
    ready: !!next.opens && next.opens <= today && !(next.closes && today > next.closes),
  }
}

export function actionFor(complaint, now) {
  const step = nextStep(complaint, now)
  if (step.daysLeft !== null && step.daysLeft >= 0 && step.daysLeft <= 14)
    return { reason: 'Filing window closing', date: step.deadline, priority: 0 }
  if (step.brokenPromise)
    return { reason: 'Promise overdue', date: step.brokenPromise, priority: 1 }
  if (step.ready) return { reason: 'Follow-up available', date: step.opens, priority: 2 }
  return null
}
