import { expect, it } from 'vitest'
import { deadlineEvent } from './calendar.js'

const stamp = new Date('2026-12-12T10:00:00Z')
const deadline = {
  caseId: 'c1',
  title: 'UPI debit, twice',
  date: '2027-03-02',
  authority: 'RBI Ombudsman',
  url: 'https://example.org/#/cases/c1',
}

it('writes the last filing day as an all-day event with reminders a week and a day before', () => {
  expect(deadlineEvent(deadline, stamp)).toBe(
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Redress//Case deadlines//EN',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      'UID:c1-2027-03-02@redress',
      'DTSTAMP:20261212T100000Z',
      'DTSTART;VALUE=DATE:20270302',
      'DTEND;VALUE=DATE:20270303',
      'SUMMARY:Last day for the RBI Ombudsman: UPI debit\\, twice',
      'DESCRIPTION:Redress case file: https://example.org/#/cases/c1',
      'URL:https://example.org/#/cases/c1',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'DESCRIPTION:Last day for the RBI Ombudsman: UPI debit\\, twice',
      'TRIGGER:-P7D',
      'END:VALARM',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'DESCRIPTION:Last day for the RBI Ombudsman: UPI debit\\, twice',
      'TRIGGER:-P1D',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ].join('\r\n'),
  )
})

it('ends the event on 1 March when the last day is 28 February', () => {
  expect(deadlineEvent({ ...deadline, date: '2027-02-28' }, stamp)).toContain(
    'DTEND;VALUE=DATE:20270301',
  )
})

it('folds long lines at 75 bytes without splitting a rupee sign', () => {
  const text = deadlineEvent({ ...deadline, title: 'Refund of ₹18,400 '.repeat(4) }, stamp)
  const lines = text.split('\r\n')
  expect(lines.every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true)
  expect(lines.filter((l) => l.includes('�'))).toEqual([])
  const summary = text.slice(text.indexOf('SUMMARY:'), text.indexOf('\r\nDESCRIPTION:'))
  expect(summary.replaceAll('\r\n ', '')).toBe(
    'SUMMARY:Last day for the RBI Ombudsman: ' + 'Refund of ₹18\\,400 '.repeat(4),
  )
})
