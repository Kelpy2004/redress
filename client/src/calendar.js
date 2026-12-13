import { named } from './ladder.js'

// rfc 5545 escapes these in text values
const escape = (text) => text.replace(/[\\;,]/g, (c) => '\\' + c).replace(/\n/g, '\\n')
const compact = (isoDate) => isoDate.replaceAll('-', '')

function nextDay(isoDate) {
  const d = new Date(isoDate + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

// fold at 75 bytes not chars, a ₹ is 3 bytes and must not split
function fold(line) {
  const parts = []
  let current = ''
  let bytes = 0
  for (const char of line) {
    const size = new TextEncoder().encode(char).length
    if (bytes + size > (parts.length ? 74 : 75)) {
      parts.push(current)
      current = ''
      bytes = 0
    }
    current += char
    bytes += size
  }
  parts.push(current)
  return parts.join('\r\n ')
}

export function deadlineEvent({ caseId, title, date, authority, url }, now = new Date()) {
  const summary = escape(`Last day for ${named(authority)}: ${title}`)
  const alarm = (trigger) => [
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${summary}`,
    `TRIGGER:${trigger}`,
    'END:VALARM',
  ]
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Redress//Case deadlines//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${caseId}-${date}@redress`,
    `DTSTAMP:${now.toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;VALUE=DATE:${compact(date)}`,
    `DTEND;VALUE=DATE:${compact(nextDay(date))}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${escape('Redress case file: ' + url)}`,
    `URL:${url}`,
    ...alarm('-P7D'),
    ...alarm('-P1D'),
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n') + '\r\n'
}
