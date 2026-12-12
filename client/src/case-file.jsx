import { useId, useRef, useState } from 'react'
import { ArrowUpRightIcon, PlusIcon, PrinterIcon } from '@phosphor-icons/react'
import { api } from './api.js'
import { CaseForm, EventForm, Field, Form } from './forms.jsx'
import {
  channels,
  displayDate,
  levels,
  money,
  outcomes,
  sectors,
  statuses,
  todayInIndia,
  types,
} from './case-labels.js'
import { draftEscalation } from './draft.js'
import { instruction, named, nextRung, urgency } from './ladder.js'
import { Ladder } from './ladder.jsx'

const replies = { rejected: 'Rejected', partial: 'Partly accepted', accepted: 'Accepted' }

function Draft({ text, to }) {
  const id = useId()
  const area = useRef(null)
  const [copied, setCopied] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(area.current.value)
      setCopied('Copied. Paste it into the complaint form.')
    } catch {
      area.current.select()
      setCopied('The browser blocked copying. The text is selected, so copy it from here.')
    }
  }
  return (
    <div className="draft">
      <label htmlFor={id}>
        Your complaint to {named(to.name)}, built from this case file. Fill in your name, check it,
        then copy it into the portal.
      </label>
      <textarea id={id} ref={area} defaultValue={text} rows={18} spellCheck />
      <div className="buttons">
        <button type="button" onClick={copy}>
          Copy text
        </button>
        {to.portal && (
          <a className="button secondary" href={to.portal} target="_blank" rel="noreferrer">
            Open the {to.name} portal <ArrowUpRightIcon aria-hidden="true" />
          </a>
        )}
        <output aria-live="polite">{copied}</output>
      </div>
    </div>
  )
}

function Evidence({ event, fresh, overdue, onEdit, onRemove, children }) {
  return (
    <li className={fresh ? 'fresh' : undefined}>
      <time dateTime={event.date.slice(0, 10)}>{displayDate(event.date)}</time>
      <div className="entry">
        <h3>
          {types[event.type]}
          <small>
            {levels[event.level]}, {channels[event.channel].toLowerCase()}
          </small>
        </h3>
        {event.reference && <span className="stamp">Ref. {event.reference}</span>}
        {event.note && <p>{event.note}</p>}
        {event.promisedBy && (
          <p className={overdue ? 'kept-not' : undefined}>
            Promised by {displayDate(event.promisedBy)}
            {overdue && ', not kept'}
          </p>
        )}
        {event.outcome && <p>Reply: {replies[event.outcome]}</p>}
        <div className="row-actions noprint">
          <button className="link" onClick={onEdit}>
            Edit
          </button>
          <button className="link" onClick={onRemove}>
            Remove
          </button>
        </div>
        {children}
      </div>
    </li>
  )
}

export function CaseFile({ record, reload }) {
  const c = record.case
  const step = record.nextStep
  const [editing, setEditing] = useState(null)
  const [drafting, setDrafting] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState(c.status)
  const path = '/cases/' + c._id
  const next = nextRung(step)
  const { headline, detail } = instruction(step)
  const tone = urgency(step)
  async function change(suffix, method, body) {
    await api(path + suffix, { method, body })
    setEditing(null)
    reload()
  }
  async function remove(suffix) {
    if (
      !window.confirm(
        suffix
          ? 'Remove this contact from the case file?'
          : 'Permanently delete this case and its timeline?',
      )
    )
      return
    try {
      await api(path + suffix, { method: 'DELETE' })
      if (suffix) reload()
      else window.location.hash = '/cases'
    } catch (err) {
      setError(err.message)
    }
  }
  const cancel = (
    <button type="button" className="quiet" onClick={() => setEditing(null)}>
      Cancel
    </button>
  )
  const events = [...c.events].sort((a, b) => new Date(a.date) - new Date(b.date))
  // Contacts on the page when it opened; anything logged after that is marked fresh.
  const [opened] = useState(() => new Set(c.events.map((e) => e._id)))
  return (
    <article className="file">
      <div className="file-tools noprint">
        <a className="back" href="#/cases">
          ‹ All cases
        </a>
        <button className="link" onClick={() => setEditing('case')}>
          Edit case
        </button>
        <button
          className="link"
          onClick={() => {
            setStatus(c.status)
            setEditing('status')
          }}
        >
          Change status
        </button>
        <button className="link" onClick={() => window.print()}>
          <PrinterIcon aria-hidden="true" size={16} /> Print
        </button>
        <button className="link danger" onClick={() => remove('')}>
          Delete
        </button>
      </div>
      <header className="file-head">
        <h1>{c.title}</h1>
        <dl className="facts">
          <div>
            <dt>Company</dt>
            <dd>{c.company}</dd>
          </div>
          <div>
            <dt>Sector</dt>
            <dd>{sectors[c.sector]}</dd>
          </div>
          <div>
            <dt>At stake</dt>
            <dd>{money(c.amountInr)}</dd>
          </div>
          <div>
            <dt>Wants</dt>
            <dd>{outcomes[c.desiredOutcome]}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>
              <span className={'status ' + c.status}>{statuses[c.status]}</span>
              {c.status === 'resolved' && ', ' + money(c.amountRecoveredInr) + ' recovered'}
            </dd>
          </div>
        </dl>
        <p className="description">{c.description}</p>
      </header>
      {error && <p role="alert">{error}</p>}
      {editing === 'case' && (
        <section className="editor" aria-label="Edit case">
          <CaseForm complaint={c} save={(body) => change('', 'PATCH', body)} cancel={cancel} />
        </section>
      )}
      {editing === 'status' && (
        <section className="editor" aria-label="Change status">
          <Form
            button="Save status"
            secondary={cancel}
            submit={(v) =>
              change('', 'PATCH', {
                status: v.status,
                amountRecoveredInr: v.status === 'resolved' ? Number(v.amount || 0) : 0,
              })
            }
          >
            <div className="grid">
              <Field
                name="status"
                label="Case status"
                options={statuses}
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              />
              {status === 'resolved' && (
                <Field
                  name="amount"
                  label="Amount recovered (₹)"
                  type="number"
                  min="0"
                  step="1"
                  defaultValue={c.amountRecoveredInr}
                />
              )}
            </div>
          </Form>
        </section>
      )}
      <section className={'next ' + (tone || 'quiet')} aria-labelledby="next-step">
        <h2 id="next-step" key={headline}>
          {headline}
        </h2>
        {detail && <p className="detail">{detail}</p>}
        {step.brokenPromise && (
          <p className="detail">
            {c.company} promised to resolve this by {displayDate(step.brokenPromise)} and did not.
          </p>
        )}
        {detail !== step.basis && step.basis && <p className="basis">{step.basis}</p>}
        {next && (
          <div className="next-actions noprint">
            <button type="button" aria-expanded={drafting} onClick={() => setDrafting(!drafting)}>
              {drafting ? 'Hide the draft' : 'Draft my escalation'}
            </button>
            {step.source && (
              <a href={step.source} target="_blank" rel="noreferrer">
                Read the rule <ArrowUpRightIcon aria-hidden="true" size={14} />
              </a>
            )}
            {step.deadlineSource && (
              <a href={step.deadlineSource} target="_blank" rel="noreferrer">
                Commission time limit <ArrowUpRightIcon aria-hidden="true" size={14} />
              </a>
            )}
          </div>
        )}
        {drafting && <Draft text={draftEscalation(c, step)} to={next} />}
      </section>
      {step.ladder.length > 0 && (
        <section className="stand" aria-labelledby="ladder-title">
          <h2 id="ladder-title">Where the case stands</h2>
          <Ladder step={step} today={todayInIndia()} />
        </section>
      )}
      <section className="evidence" aria-labelledby="evidence-title">
        <div className="section-head">
          <h2 id="evidence-title">Evidence</h2>
          <button className="noprint" onClick={() => setEditing('new')}>
            <PlusIcon size={16} aria-hidden="true" /> Log a contact
          </button>
        </div>
        {editing === 'new' && (
          <section className="editor" aria-label="Log a contact">
            <EventForm save={(body) => change('/events', 'POST', body)} cancel={cancel} />
          </section>
        )}
        {events.length ? (
          <ol className="timeline">
            {events.map((e) => (
              <Evidence
                key={e._id}
                fresh={!opened.has(e._id)}
                event={e}
                overdue={!!step.brokenPromise && e.promisedBy?.slice(0, 10) === step.brokenPromise}
                onEdit={() => setEditing(e._id)}
                onRemove={() => remove('/events/' + e._id)}
              >
                {editing === e._id && (
                  <EventForm
                    event={e}
                    save={(body) => change('/events/' + e._id, 'PATCH', body)}
                    cancel={cancel}
                  />
                )}
              </Evidence>
            ))}
          </ol>
        ) : (
          <p className="empty-line">
            No contacts logged yet. Log the complaint you made to the company to start the clock.
          </p>
        )}
      </section>
    </article>
  )
}
