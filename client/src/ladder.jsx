import { useEffect, useRef, useState } from 'react'
import { ArrowUpRightIcon } from '@phosphor-icons/react'
import { displayDate } from './case-labels.js'
import { ladderLayout, summary, urgency } from './ladder.js'

const stateText = {
  passed: 'Done',
  current: 'Your case is here',
  open: 'Open now',
  due: 'Act now',
  waiting: 'Not open yet',
  closed: 'Window closed',
  later: 'Later',
}

function dates(rung, i) {
  if (i === 0) return 'Since ' + displayDate(rung.opens)
  if (rung.level === 'commission')
    return rung.closes
      ? 'Two-year limit ends ' + displayDate(rung.closes)
      : 'Add the cause date to see the limit'
  if (!rung.opens) return 'Opens on an unsatisfactory reply'
  return (
    'Opens ' +
    displayDate(rung.opens) +
    (rung.closes ? ', last day ' + displayDate(rung.closes) : '')
  )
}

// The ladder draws itself the first time it scrolls into view: each rung's window grows in turn
// from the bottom, as a case climbs, then today's line rises and a missed promise drops in.
function useFirstSight() {
  const ref = useRef(null)
  const [seen, setSeen] = useState('')
  useEffect(() => {
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        setSeen('play')
        watcher.disconnect()
        // After the opening sequence, later changes animate at once instead of on its schedule.
        setTimeout(() => setSeen('play settled'), 1800)
      },
      { threshold: 0.35 },
    )
    watcher.observe(ref.current)
    return () => watcher.disconnect()
  }, [])
  return [ref, seen]
}

export function Ladder({ step, today }) {
  const [ref, seen] = useFirstSight()
  const layout = ladderLayout(step, today)
  return (
    <figure ref={ref} className={'ladder ' + seen}>
      <figcaption className="visually-hidden">
        The case’s escalation ladder on a time axis, from the company up to the consumer commission
      </figcaption>
      <ol className="rungs">
        {layout.rungs.map((rung, i) => (
          <li key={rung.level} className={'rung ' + rung.state} style={{ '--i': i }}>
            <div className="rung-label">
              <b>{rung.name}</b>
              <span className="rung-state">{stateText[rung.state]}</span>
              <small>{dates(rung, i)}</small>
              {(rung.portal || rung.source) && (
                <span className="rung-links">
                  {rung.portal && (
                    <a href={rung.portal} target="_blank" rel="noreferrer">
                      Portal <ArrowUpRightIcon aria-hidden="true" size={12} weight="bold" />
                    </a>
                  )}
                  {rung.source && (
                    <a href={rung.source} target="_blank" rel="noreferrer">
                      Rule <ArrowUpRightIcon aria-hidden="true" size={12} weight="bold" />
                    </a>
                  )}
                </span>
              )}
            </div>
            <div className="track" aria-hidden="true">
              {rung.from !== null && (
                <span
                  className={
                    'window' + (rung.fade ? ' fade' : '') + (rung.clipped ? ' clipped' : '')
                  }
                  style={{ left: rung.from + '%', width: rung.to - rung.from + '%' }}
                />
              )}
              <span className="today-line" style={{ translate: layout.today + '% 0' }} />
              {i === 0 && layout.promise !== null && (
                <span className="pin" style={{ translate: layout.promise + '% 0' }}>
                  <span className="pin-mark">
                    <span>Promise missed</span>
                  </span>
                </span>
              )}
            </div>
          </li>
        ))}
      </ol>
      <div className="axis" aria-hidden="true">
        {layout.ticks.map((tick) => (
          <span key={tick.label} style={{ left: tick.at + '%' }}>
            {tick.label}
          </span>
        ))}
        <b style={{ translate: layout.today + '% 0' }}>
          <span>Today</span>
        </b>
      </div>
      {step.brokenPromise && (
        <p className="visually-hidden">
          A promise to resolve by {displayDate(step.brokenPromise)} was not kept.
        </p>
      )}
    </figure>
  )
}

// Three rising steps, one per rung, coloured by state: the ladder at the size of a list row.
export function LadderMini({ step }) {
  const tone = urgency(step) || 'quiet'
  if (!step.ladder.length) return <span className="mini-text">{step.title}</span>
  const current = step.level === 'company' ? 0 : step.level === 'commission' ? 2 : 1
  return (
    <span className={'mini ' + tone}>
      <span className="steps" aria-hidden="true">
        {step.ladder.map((rung, i) => (
          <i
            key={rung.level}
            className={
              i < current ? 'passed' : i === current ? 'current' : i === current + 1 ? 'up' : ''
            }
          />
        ))}
      </span>
      <span className="mini-text">{summary(step)}</span>
    </span>
  )
}
