import type { Route } from '@redress/rules'
import type { Pack } from '@redress/rules/packs'
import { type SubmitEvent, useState } from 'react'
import { type Complaint, type Contact, routesOf } from '../complaint.ts'
import type { Desk } from '../desk.ts'
import { Lanes } from '../lanes.tsx'
import { nextStep } from '../next-step.ts'
import { contactText, displayDate, displayMoney, ruleInWords } from '../words.ts'
import { ContactForm } from './contact-form.tsx'
import { AddDevice } from './devices.tsx'
import { useAttempt } from './hooks.ts'

interface Props {
  desk: Desk
  file: Desk['cases'][number]
  packs: Pack[]
  today: string
}

export function CaseView({ desk, file, packs, today }: Props) {
  const { id, doc, role, removed, damaged } = file
  const routes = routesOf(doc, today, packs)
  const step = nextStep(doc, routes, today)
  const contacts = [...doc.contacts].sort((a, b) => a.date.localeCompare(b.date))
  const complained = contacts.find(({ level, type }) => level === 'company' && type === 'filed')
  const [editing, setEditing] = useState<string | null>(null)
  const change = async (edit: (complaint: Complaint) => void) => {
    await desk.change(id, edit)
    void desk.sync()
    setEditing(null)
  }
  const canWrite = !removed

  return (
    <article className="case">
      <header>
        <h1>{doc.title}</h1>
        <p>
          {doc.company}
          {doc.amount !== undefined && `, ${displayMoney(doc.amount, doc.currency)}`}
        </p>
      </header>
      {removed && (
        <p className="notice">
          You no longer have access to this case. What's here is what you had until then.
        </p>
      )}
      {damaged && (
        <p className="notice" role="alert">
          The server sent something for this case that doesn't add up, and Redress ignored it. An
          edit from another device may be missing.
        </p>
      )}
      <div className="step" data-tone={step.tone}>
        <h2>{step.headline}</h2>
        <p>{step.detail}</p>
        {canWrite && <MissingFacts routes={routes} doc={doc} today={today} onSave={change} />}
      </div>
      {routes.length > 0 && <Lanes routes={routes} complaint={complained?.date} today={today} />}

      <section>
        <h2 className="section-title">What happened</h2>
        <ol className="contacts">
          {contacts.map((contact) =>
            editing === contact.id ? (
              <li key={contact.id}>
                <ContactForm
                  title="Change this contact"
                  contact={contact}
                  routes={routes}
                  today={today}
                  onCancel={() => setEditing(null)}
                  onSave={(fields) => change((complaint) => replace(complaint, contact.id, fields))}
                />
              </li>
            ) : (
              <li key={contact.id}>
                <time dateTime={contact.date}>{displayDate(contact.date)}</time>
                <div>
                  <b>{contactText(contact, doc.company, routes)}</b>
                  {contact.reference && <span className="stamp">{contact.reference}</span>}
                  {contact.note && <p>{contact.note}</p>}
                  {contact.by !== desk.me.id && doc.names[contact.by] && (
                    <small>Added by {doc.names[contact.by]}</small>
                  )}
                  {canWrite && (
                    <span className="contact-actions">
                      <button className="link" onClick={() => setEditing(contact.id)}>
                        Change
                      </button>
                      <button
                        className="link danger"
                        onClick={() => {
                          if (confirm('Delete this contact?')) {
                            void change((complaint) => remove(complaint, contact.id))
                          }
                        }}
                      >
                        Delete
                      </button>
                    </span>
                  )}
                </div>
              </li>
            ),
          )}
        </ol>
        {canWrite && editing === 'new' && (
          <ContactForm
            title="Add a contact"
            routes={routes}
            today={today}
            onCancel={() => setEditing(null)}
            onSave={(fields) =>
              change((complaint) => {
                complaint.contacts.push({ ...fields, id: crypto.randomUUID(), by: desk.me.id })
              })
            }
          />
        )}
        {canWrite && editing !== 'new' && (
          <button onClick={() => setEditing('new')}>Add a contact</button>
        )}
      </section>

      {routes.length > 0 && (
        <section>
          <h2 className="section-title">The rules behind the dates</h2>
          <dl className="rules">
            {routes.map(({ id: route, name, note, rule, source }) => {
              const { opens, closes } = ruleInWords(rule)
              return (
                <div key={route}>
                  <dt>{name}</dt>
                  <dd>
                    {opens} {closes} <a href={source}>Read the rule</a>
                  </dd>
                  <dd>{note}</dd>
                </div>
              )
            })}
          </dl>
        </section>
      )}
      {role === 'owner' && <Sharing desk={desk} id={id} />}
    </article>
  )
}

function remove(complaint: Complaint, id: string) {
  const at = complaint.contacts.findIndex((contact) => contact.id === id)
  if (at >= 0) complaint.contacts.splice(at, 1)
}

// field by field, so someone else's edit to another field of the same contact survives
function replace(complaint: Complaint, id: string, fields: Omit<Contact, 'id' | 'by'>) {
  const contact = complaint.contacts.find((found) => found.id === id)
  if (!contact) return
  for (const name of ['outcome', 'final', 'reference', 'note'] as const) {
    if (fields[name] === undefined) delete contact[name]
  }
  for (const [name, value] of Object.entries(fields)) {
    if (contact[name as keyof Contact] !== value) Object.assign(contact, { [name]: value })
  }
}

interface FactsProps {
  routes: Route[]
  doc: Complaint
  today: string
  onSave: (edit: (complaint: Complaint) => void) => Promise<void>
}

function MissingFacts({ routes, doc, today, onSave }: FactsProps) {
  const needs = new Set(routes.flatMap((route) => route.needs))
  const { isBusy, problem, attempt } = useAttempt()
  if (!needs.has('responseDays') && !needs.has('cause')) return null
  function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const days = Number(form.get('responseDays'))
    const cause = String(form.get('cause') ?? '')
    void attempt(() =>
      onSave((complaint) => {
        if (days) complaint.responseDays = days
        if (cause) complaint.cause = cause
      }),
    )
  }
  return (
    <form className="facts" onSubmit={save} aria-label="Missing dates">
      {needs.has('responseDays') && (
        <label>
          Days {doc.company} has to answer
          <input name="responseDays" type="number" min={1} max={365} />
        </label>
      )}
      {needs.has('cause') && (
        <label>
          Day the problem happened
          <input name="cause" type="date" max={today} />
        </label>
      )}
      {problem && <p role="alert">{problem}</p>}
      <button disabled={isBusy}>Save</button>
    </form>
  )
}

function Sharing({ desk, id }: { desk: Desk; id: string }) {
  const { isBusy, problem, attempt } = useAttempt()
  const helpers = desk.helpers(id)
  return (
    <details className="sharing">
      <summary>Share this case</summary>
      <p>
        A relative or an adviser can read this case and add to it. They see none of your other
        cases.
      </p>
      <ul className="people">
        {helpers.map((helper) => (
          <li key={helper.id}>
            <b>{helper.name}</b>
            <button
              className="link danger"
              disabled={isBusy}
              onClick={() => {
                if (
                  confirm(
                    `Stop sharing with ${helper.name}? You can't share it with that device again.`,
                  )
                ) {
                  void attempt(() => desk.stopSharing(id, helper.id))
                }
              }}
            >
              Stop sharing
            </button>
          </li>
        ))}
      </ul>
      {problem && <p role="alert">{problem}</p>}
      <AddDevice
        title="Share with someone"
        label="Their name"
        onAdd={(device, name) => desk.share(id, device, name)}
      />
    </details>
  )
}
