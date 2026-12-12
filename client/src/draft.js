import { displayDate, money, types } from './case-labels.js'
import { named, nextRung } from './ladder.js'

const by = {
  email: 'by email',
  phone: 'by phone',
  chat: 'by chat',
  portal: 'on a portal',
  letter: 'by letter',
  in_person: 'in person',
}
const outcomes = { rejected: 'rejected', partial: 'partly accepted', accepted: 'accepted' }

function request(complaint) {
  const asks = {
    refund: complaint.amountInr ? 'refund ' + money(complaint.amountInr) : 'refund the amount paid',
    replacement: 'replace the product',
    repair: 'repair the product',
    service: 'provide the service I paid for',
  }
  return asks[complaint.desiredOutcome] || 'resolve my complaint'
}

function line(event) {
  let text = `${displayDate(event.date)}: ${types[event.type]} ${by[event.channel]}`
  if (event.outcome) text += ': ' + outcomes[event.outcome]
  text += '.'
  if (event.reference) text += ` Reference ${event.reference}.`
  if (event.promisedBy) text += ` Promised by ${displayDate(event.promisedBy)}.`
  if (event.note) text += ' ' + event.note
  return text
}

// A plain template, not generated text: every sentence comes from what the user logged. Without
// a signer the closing keeps placeholders for the user to fill in.
export function draftEscalation(complaint, step, signer) {
  const to = nextRung(step).name
  const { company } = complaint
  const events = [...complaint.events].sort((a, b) => new Date(a.date) - new Date(b.date))
  return [
    `To: ${to}`,
    `Subject: Complaint against ${company}: ${complaint.title}`,
    '',
    `I am escalating my complaint against ${company}, which has not resolved it.`,
    '',
    'What happened',
    complaint.description,
    ...(complaint.amountInr ? [`Amount in dispute: ${money(complaint.amountInr)}`] : []),
    ...(events.length ? ['', 'Timeline', ...events.map(line)] : []),
    ...(step.brokenPromise
      ? [
          '',
          `${company} promised to resolve this by ${displayDate(step.brokenPromise)} and did not.`,
        ]
      : []),
    '',
    `I request ${named(to)} to direct ${company} to ${request(complaint)}.`,
    '',
    'Yours faithfully,',
    signer?.name ?? '[Your name]',
    signer?.email ?? '[Your phone or email]',
  ].join('\n')
}
