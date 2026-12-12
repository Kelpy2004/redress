import { useEffect, useState } from 'react'
import {
  ArrowRightIcon,
  CalendarCheckIcon,
  FolderSimpleIcon,
  PlusIcon,
  TrayIcon,
} from '@phosphor-icons/react'
import { api } from './api.js'
import { CaseForm } from './forms.jsx'
import { displayDate, money, sectors, statuses } from './case-labels.js'
import { CaseFile } from './case-file.jsx'
import { LadderMini } from './ladder.jsx'

function OpenCaseLink() {
  return (
    <a className="button" href="#/new">
      <PlusIcon size={18} aria-hidden="true" />
      Open a case
    </a>
  )
}

function Dashboard({ summary }) {
  const [openedAt] = useState(() => new Date())
  const { totals, actions, recent } = summary
  return (
    <>
      <div className="heading">
        <div>
          <p className="desk-date">
            {new Intl.DateTimeFormat('en-IN', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            }).format(openedAt)}
          </p>
          <h1>Case desk.</h1>
        </div>
        <OpenCaseLink />
      </div>
      <div className="desk-layout">
        <section className="queue">
          <div className="section-head">
            <h2>Action needed</h2>
            <span className="count" aria-label={actions.length + ' cases needing action'}>
              {actions.length}
            </span>
          </div>
          {actions.length ? (
            <ul className="rows">
              {actions.map((a) => (
                <li key={a.id}>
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
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty">
              <CalendarCheckIcon size={32} weight="duotone" aria-hidden="true" />
              <p>You have no follow-ups due.</p>
              <small>
                When a promise or filing date needs attention, its case will appear here.
              </small>
            </div>
          )}
          {recent.length > 0 && (
            <section className="recent">
              <div className="section-head">
                <h2>Recent files</h2>
                <a href="#/cases">
                  View all <ArrowRightIcon aria-hidden="true" />
                </a>
              </div>
              <ul>
                {recent.map((c) => (
                  <li key={c._id}>
                    <a href={'#/cases/' + c._id}>
                      <FolderSimpleIcon weight="duotone" size={28} aria-hidden="true" />
                      <span>
                        <b>{c.title}</b>
                        <small>{c.company}</small>
                      </span>
                      <em className={'status ' + c.status}>{statuses[c.status]}</em>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </section>
        <aside className="register">
          <div className="account-ledger">
            <h2>Case balance</h2>
            <div className="ledger">
              <div>
                <span>Active cases</span>
                <strong>{totals.open + totals.escalated}</strong>
              </div>
              <div>
                <span>At stake</span>
                <strong>{money(totals.atStake)}</strong>
              </div>
              <div>
                <span>Recovered</span>
                <strong>{money(totals.recovered)}</strong>
              </div>
            </div>
          </div>
          <h2>Case register</h2>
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
        <h1>My cases</h1>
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
        <ul className="rows case-rows">
          {cases.map((c) => (
            <li key={c._id}>
              <a href={'#/cases/' + c._id}>
                <span className="row-main">
                  <b>{c.title}</b>
                  <small>
                    {c.company}, {sectors[c.sector]}
                  </small>
                </span>
                <LadderMini step={c.nextStep} />
                <span className="row-side">
                  <em className={'status ' + c.status}>{statuses[c.status]}</em>
                  <small>{money(c.amountInr)}</small>
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty">
          <TrayIcon size={32} weight="duotone" aria-hidden="true" />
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

export function Workspace({ route, onExpired }) {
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
        <h1>Open a case</h1>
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
  return <CaseFile key={path} record={state.value} reload={() => setVersion(version + 1)} />
}
