import type { Route } from '@redress/rules'
import type { CSSProperties } from 'react'
import { timeline } from './timeline.ts'
import { displayDate } from './words.ts'

const stateText: Record<Route['state'], string> = {
  unknown: 'Not open yet',
  waiting: 'Not open yet',
  open: 'Open now',
  closed: 'Closed',
  settled: 'Settled',
}

function datesOf({ opens, closes, state }: Route) {
  if (state === 'settled') return 'The company accepted your complaint'
  if (opens && closes) return `${displayDate(opens)} to ${displayDate(closes)}`
  if (opens) return `From ${displayDate(opens)}`
  if (closes) return `Until ${displayDate(closes)}`
  return state === 'open' ? 'Any time' : 'Opens when the company says no'
}

const place = (from: number, to: number) =>
  ({ left: `${from}%`, width: `${to - from}%` }) satisfies CSSProperties

interface Props {
  routes: Route[]
  complaint: string | undefined
  today: string
}

// Routes run side by side, so each gets a lane on one shared time axis.
export function Lanes({ routes, complaint, today }: Props) {
  const drawn = timeline(routes, complaint, today)
  return (
    <figure className="lanes">
      <figcaption className="visually-hidden">
        When each route opens and closes. The dates are also written next to each route.
      </figcaption>
      <ul>
        {drawn.lanes.map(({ route, wait, open }) => (
          <li key={route.id} data-state={route.state}>
            <div className="lane-label">
              <b>{route.name}</b>
              <span className="lane-state">{stateText[route.state]}</span>
              <span className="lane-dates">{datesOf(route)}</span>
              <span className="lane-links">
                <a href={route.portal}>Where to file</a>
                <a href={route.source}>The rule</a>
              </span>
            </div>
            <div className="lane-track" aria-hidden="true">
              {wait && <span className="lane-wait" style={place(wait.from, wait.to)} />}
              {open && (
                <span
                  className="lane-open"
                  data-fades={open.fades}
                  style={place(open.from, open.to)}
                />
              )}
              <span className="lane-today" style={{ left: `${drawn.today}%` }} />
            </div>
          </li>
        ))}
      </ul>
      <div className="lane-axis" aria-hidden="true">
        {drawn.ticks.map(({ at, label }) => (
          <span key={at} style={{ left: `${at}%` }}>
            {label}
          </span>
        ))}
        <b style={{ left: `${drawn.today}%` }}>Today</b>
      </div>
    </figure>
  )
}
