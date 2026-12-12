import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { ArrowRightIcon, PlusIcon } from '@phosphor-icons/react'
import { api } from './api.js'
import { CaseForm } from './forms.jsx'
import { displayDate, money, sectors, statuses, todayInIndia } from './case-labels.js'
import { CaseFile } from './case-file.jsx'
import { currentRung, summary, urgency } from './ladder.js'
import { TicketCard } from './ticket-card.jsx'
import { Count, RiseText } from './app-motion.jsx'
import { TicketDeck } from './ticket-deck.jsx'
import { openTicket, rowMotion } from './motion-settings.js'

function OpenCaseLink() {
  return (
    <a className="button" href="#/new">
      <PlusIcon size={18} aria-hidden="true" />
      Open a case
    </a>
  )
}

const daysUntil = (date) => Math.round((Date.parse(date) - Date.parse(todayInIndia())) / 864e5)
const washes = { due: '#fbe4e1', open: '#fdf0c4', stamp: '#ecebf7', done: '#e2efe7' }

// Each case that needs something from the user becomes a ticket on the desk.
function actionCard(action) {
  const days = daysUntil(action.date)
  const tone = action.priority === 2 ? 'open' : 'due'
  return {
    caption: action.reason + '.',
    wash: washes[tone],
    href: '#/cases/' + action.id,
    ticket: {
      tone,
      kind: 'Action needed',
      title: action.title,
      sub: action.company,
      next: action.reason + ', ' + displayDate(action.date),
      stub: {
        big: Math.abs(days),
        label: days < 0 ? 'days late' : days === 1 ? 'day left' : 'days left',
        dateLabel: 'Due',
        date: displayDate(action.date),
      },
    },
  }
}

function Dashboard({ summary }) {
  const [openedAt] = useState(() => new Date())
  const { totals, actions, recent } = summary
  const noCases = totals.open + totals.escalated + totals.resolved + totals.abandoned === 0
  return (
    <>
      <section className={'desk-band' + (actions.length ? '' : ' clear')}>
        <div className="desk-band-inner">
          {actions.length > 0 && <TicketDeck cards={actions.map(actionCard)} />}
          <div className="desk-side">
            <p className="desk-date">
              {new Intl.DateTimeFormat('en-IN', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              }).format(openedAt)}
            </p>
            <RiseText
              className="display"
              text={
                noCases
                  ? 'No cases yet.'
                  : actions.length === 0
                    ? 'Nothing is due today.'
                    : actions.length === 1
                      ? 'One case needs you.'
                      : actions.length + ' cases need you.'
              }
            />
            <OpenCaseLink />
          </div>
        </div>
      </section>{' '}
      <dl className="tally">
        <div>
          <dt>Active cases</dt>
          <dd>
            <Count value={totals.open + totals.escalated} />
          </dd>
        </div>
        <div>
          <dt>At stake</dt>
          <dd>
            <Count value={totals.atStake} format={money} />
          </dd>
        </div>
        <div>
          <dt>Recovered</dt>
          <dd>
            <Count value={totals.recovered} format={money} />
          </dd>
        </div>
      </dl>
      <div className="desk-layout">
        <section className="queue">
          <h2 className="band-title">Action needed</h2>
          {actions.length ? (
            <ul className="rows">
              {actions.map((a, i) => (
                <motion.li key={a.id} {...rowMotion(i)}>
                  <a href={'#/cases/' + a.id}>
                    <span>
                      <b>{a.title}</b>
                      <small>{a.company}</small>
                    </span>
                    <span className={'reason' + (a.priority === 2 ? ' open' : '')}>
                      {a.reason}
                      <small>{displayDate(a.date)}</small>
                    </span>
                  </a>
                </motion.li>
              ))}
            </ul>
          ) : (
            <div className="empty">
              <p>{noCases ? 'Nothing to chase yet.' : 'You have no follow-ups due.'}</p>
              <small>
                {noCases
                  ? 'Open a case with the first ticket number you were given, and Redress works out the next step.'
                  : 'When a promise or filing date needs attention, its case will appear here.'}
              </small>
            </div>
          )}
        </section>
        <aside className="register">
          {recent.length > 0 && (
            <section className="recent">
              <h2 className="band-title">Recent files</h2>
              <ul>
                {recent.map((c, i) => (
                  <motion.li key={c._id} {...rowMotion(i)}>
                    <a href={'#/cases/' + c._id}>
                      <span>
                        <b>{c.title}</b>
                        <small>{c.company}</small>
                      </span>
                      <em className={'status ' + c.status}>{statuses[c.status]}</em>
                    </a>
                  </motion.li>
                ))}
              </ul>
            </section>
          )}
          <h2 className="band-title">Case register</h2>
          <div className="counts">
            {Object.entries(statuses).map(([key, label]) => (
              <a key={key} href={'#/cases?status=' + key}>
                {label}
                <span>
                  {totals[key]} <ArrowRightIcon size={14} aria-hidden="true" />
                </span>
              </a>
            ))}
          </div>
        </aside>
      </div>
    </>
  )
}
// A case as a ticket: its status and sector, where it stands on the ladder, what is at stake.
function caseTicket(c) {
  const step = c.nextStep
  const live = c.status === 'open' || c.status === 'escalated'
  const tone = live ? urgency(step) || 'stamp' : 'done'
  return {
    tone,
    kind: statuses[c.status],
    code: sectors[c.sector],
    title: c.title,
    sub: c.company,
    rungs: step.ladder.length ? step.ladder.map((rung) => rung.name) : null,
    now: currentRung(step),
    next: step.ladder.length ? summary(step) : step.title,
    stub: {
      big: money(c.status === 'resolved' ? c.amountRecoveredInr : c.amountInr),
      label: c.status === 'resolved' ? 'recovered' : 'at stake',
      dateLabel: step.deadline && 'Last day, ' + step.deadlineFor,
      date: step.deadline && displayDate(step.deadline),
    },
  }
}

function CaseList({ cases, query }) {
  const filter = (name) => (e) => {
    const params = new URLSearchParams(query)
    if (e.target.value) params.set(name, e.target.value)
    else params.delete(name)
    window.location.hash = '/cases?' + params
  }
  return (
    <>
      <div className="heading">
        <RiseText className="display" text="My cases" />
        <OpenCaseLink />
      </div>
      <div className="filters">
        {[
          ['status', statuses],
          ['sector', sectors],
        ].map(([key, options]) => (
          <label key={key}>
            {key === 'status' ? 'Status' : 'Sector'}{' '}
            <select value={query.get(key) || ''} onChange={filter(key)}>
              <option value="">All</option>
              {Object.entries(options).map(([v, s]) => (
                <option key={v} value={v}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {cases.length ? (
        <ul className="ticket-grid">
          {cases.map((c, i) => {
            const ticket = caseTicket(c)
            return (
              <motion.li
                key={c._id}
                style={{ '--tilt': (i % 2 ? 1.2 : -1.4) + 'deg' }}
                initial={{ opacity: 0, y: 60, rotate: i % 2 ? 6 : -6 }}
                whileInView={{ opacity: 1, y: 0, rotate: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ type: 'spring', stiffness: 80, damping: 15, delay: (i % 6) * 0.07 }}
              >
                <a
                  href={'#/cases/' + c._id}
                  aria-label={c.title + ', ' + c.company}
                  onClick={(e) => openTicket(e, washes[ticket.tone] || washes.stamp)}
                >
                  <TicketCard {...ticket} />
                </a>
              </motion.li>
            )
          })}
        </ul>
      ) : (
        <div className="empty">
          <p>{query.size ? 'No cases match these filters.' : 'Your case register is empty.'}</p>
          {query.size ? (
            <a href="#/cases">Clear filters</a>
          ) : (
            <small>Choose “Open a case” to record your first complaint.</small>
          )}
        </div>
      )}
    </>
  )
}

export function Workspace({ route, onExpired, user }) {
  const [version, setVersion] = useState(0)
  const [state, setState] = useState({})
  const [path, query = ''] = route.split('?')
  const endpoint =
    path === '/new'
      ? null
      : path === '/cases' || /^\/cases\/[a-f\d]{24}$/i.test(path)
        ? route
        : '/dashboard'
  useEffect(() => {
    if (!endpoint) return
    const controller = new AbortController()
    api(endpoint, { signal: controller.signal })
      .then((value) => {
        if (!controller.signal.aborted) setState({ value, endpoint })
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        if (err.status === 401) onExpired()
        else setState({ error: err.message, endpoint })
      })
    return () => controller.abort()
  }, [endpoint, version, onExpired])
  if (path === '/new')
    return (
      <>
        <a href="#/cases" className="back">
          ‹ All cases
        </a>
        <RiseText className="display" text="Open a case" />
        <CaseForm
          save={async (body) => {
            const res = await api('/cases', { method: 'POST', body })
            window.location.hash = '/cases/' + res.case._id
          }}
        />
      </>
    )
  // A save reloads the same page in place, so it stays on screen and can show what changed.
  if (state.endpoint !== endpoint) return <output>Loading your case files…</output>
  if (state.error)
    return (
      <div className="outage" role="alert">
        <p>{state.error}</p>
        <button onClick={() => setVersion(version + 1)}>Try again</button>
      </div>
    )
  if (endpoint === '/dashboard') return <Dashboard summary={state.value} />
  if (path === '/cases')
    return <CaseList cases={state.value.cases} query={new URLSearchParams(query)} />
  return (
    <CaseFile key={path} record={state.value} reload={() => setVersion(version + 1)} user={user} />
  )
}
