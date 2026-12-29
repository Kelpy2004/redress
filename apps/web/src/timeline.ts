import type { Route } from '@redress/rules'

const day = 86_400_000
// a last day further away than this would squeeze the weeks that matter
const farAway = 400 * day
const maxTicks = 6

const months = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' })

function monthTicks(start: number, end: number) {
  const firsts: Date[] = []
  const from = new Date(start)
  for (let month = 1; ; month++) {
    const first = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + month, 1))
    if (first.getTime() > end) break
    firsts.push(first)
  }
  const every = Math.ceil(firsts.length / maxTicks)
  return firsts.filter((_, i) => i % every === 0)
}

// positions in percent, so the drawing stretches to any width
export function timeline(routes: Route[], complaint: string | undefined, today: string) {
  const now = Date.parse(today)
  const began = complaint ? Math.min(Date.parse(complaint), now) : now
  const last = Math.max(
    now + 60 * day,
    began + 90 * day,
    ...routes.flatMap(({ opens, closes }) => {
      const opening = opens ? Date.parse(opens) : now
      const closing = closes ? Date.parse(closes) : 0
      const isNear = closing <= Math.max(now, opening) + farAway
      return [opening + 45 * day, isNear ? closing : 0]
    }),
  )
  const start = began - (last - began) * 0.04
  const end = last + (last - began) * 0.06
  const at = (time: number) => Math.round(((time - start) / (end - start)) * 1000) / 10

  const lanes = routes.map((route) => {
    const { state, opens, closes } = route
    const isDrawn = opens !== null || state === 'open' || closes !== null
    const from = opens ? at(Date.parse(opens)) : 0
    const fades = !closes || Date.parse(closes) > end
    return {
      route,
      wait: opens && complaint ? { from: at(began), to: from } : null,
      open: isDrawn ? { from, to: fades ? 100 : at(Date.parse(closes)), fades } : null,
    }
  })
  let year = 0
  const ticks = monthTicks(start, end).map((first) => {
    const label = months.format(first)
    const isNewYear = first.getUTCFullYear() !== year
    year = first.getUTCFullYear()
    return { at: at(first.getTime()), label: isNewYear ? `${label} ${year}` : label }
  })
  return { today: at(now), lanes, ticks }
}
