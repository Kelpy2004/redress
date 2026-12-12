import { displayDate } from './case-labels.js'

const dayMs = 86400000
const phrases = {
  Company: 'the company',
  'RBI Ombudsman': 'the RBI Ombudsman',
  'Insurance Ombudsman': 'the Insurance Ombudsman',
  'National Consumer Helpline': 'the National Consumer Helpline',
  'Consumer commission': 'the consumer commission',
}
// The authority's name as it reads inside a sentence: "the RBI Ombudsman", but "AirSewa".
export const named = (name) => phrases[name] || name

// The engine's levels map onto three rungs: the company, its sector's authority, the commission.
const rungIndex = (level) => (level === 'company' ? 0 : level === 'commission' ? 2 : 1)
export const currentRung = (step) => rungIndex(step.level)

export function nextRung(step) {
  return step.ladder[rungIndex(step.level) + 1] || null
}

const closing = (step) => step.daysLeft !== null && step.daysLeft >= 0 && step.daysLeft <= 14

// Mirrors the dashboard's action rules so a case reads the same in the list and on its page.
export function urgency(step) {
  if (!step.ladder.length) return null
  if (closing(step) || step.brokenPromise) return 'due'
  return step.ready ? 'open' : null
}

export function summary(step) {
  const next = nextRung(step)
  if (!next) return step.title
  if (closing(step)) return `${step.deadlineFor} closes in ${step.daysLeft} days`
  if (step.brokenPromise) return 'Promise missed ' + displayDate(step.brokenPromise)
  if (step.ready) return next.name + ' open now'
  if (step.opens) return `${next.name} opens ${displayDate(step.opens)}`
  return step.title
}

export function instruction(step) {
  const next = nextRung(step)
  const fallback = { headline: step.title, detail: step.basis }
  if (!next) return fallback
  if (step.daysLeft < 0)
    return {
      headline: `The last day for ${named(step.deadlineFor)} was ${displayDate(step.deadline)}.`,
      detail: step.basis,
    }
  const left = step.daysLeft === 0 ? 'today' : `${step.daysLeft} days from today`
  const detail =
    step.deadline &&
    `Last day for ${named(step.deadlineFor)}: ${displayDate(step.deadline)}, ${left}.`
  if (step.ready) return { headline: `You can escalate to ${named(next.name)} now.`, detail }
  if (step.opens)
    return {
      headline: `Give the company until ${displayDate(step.opens)}, then escalate to ${named(next.name)}.`,
      detail,
    }
  return fallback
}

// The first of each month on the axis, about six labels whatever the span.
function months(start, end) {
  const firsts = []
  const date = new Date(start)
  for (let m = 1; ; m++) {
    const first = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + m, 1)
    if (first > end) break
    firsts.push(new Date(first))
  }
  const every = Math.ceil(firsts.length / 6)
  return firsts
    .filter((_, i) => i % every === 0)
    .map((first, i, kept) => ({
      at: first.getTime(),
      label: new Intl.DateTimeFormat('en-IN', {
        month: 'short',
        year:
          i === 0 || kept[i - 1].getUTCFullYear() !== first.getUTCFullYear()
            ? 'numeric'
            : undefined,
        timeZone: 'UTC',
      }).format(first),
    }))
}

// Where each rung's window sits on a shared time axis, as percentages of its width.
export function ladderLayout(step, today) {
  const [company, authority, commission] = step.ladder
  const current = rungIndex(step.level)
  const due = urgency(step) === 'due'
  const now = Date.parse(today)
  const received = Date.parse(company.opens)
  const first = Math.min(received, now)
  const last = Math.max(
    now,
    received + 45 * dayMs,
    ...[authority.opens, authority.closes].filter(Boolean).map(Date.parse),
  )
  const start = first - (last - first) * 0.04
  const end = last + (last - first) * 0.12
  const at = (date) => {
    const share = ((typeof date === 'number' ? date : Date.parse(date)) - start) / (end - start)
    return Math.round(Math.min(1, Math.max(0, share)) * 1000) / 10
  }

  const spans = [
    { from: company.opens, to: authority.opens || today, fade: !authority.opens },
    { from: authority.opens, to: authority.closes, fade: !authority.closes },
    { from: company.opens, to: commission.closes, fade: !commission.closes },
  ]
  const rungs = step.ladder.map((rung, i) => {
    let state = i < current ? 'passed' : i === current ? 'current' : 'later'
    if (i === current + 1)
      state = due
        ? 'due'
        : step.ready
          ? 'open'
          : rung.closes && today > rung.closes
            ? 'closed'
            : 'waiting'
    const { from, to, fade } = spans[i]
    return {
      ...rung,
      state,
      from: from ? at(from) : null,
      to: from && to ? at(to) : 100,
      fade: !!from && fade,
      clipped: !!to && Date.parse(to) > end,
    }
  })
  return {
    rungs,
    today: at(today),
    promise: step.brokenPromise ? at(step.brokenPromise) : null,
    ticks: months(start, end).map((t) => ({ label: t.label, at: at(t.at) })),
  }
}
