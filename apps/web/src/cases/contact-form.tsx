import type { Route } from '@redress/rules'
import { type SubmitEvent, useState } from 'react'
import type { Contact } from '../complaint.ts'
import { useAttempt } from './hooks.ts'

type Fields = Omit<Contact, 'id' | 'by'>

const channels: Record<Contact['channel'], string> = {
  phone: 'Phone',
  email: 'Email',
  letter: 'Letter',
  form: 'Online form',
  chat: 'Chat',
}
const types: Record<Contact['type'], string> = {
  filed: 'I complained',
  reply: 'They answered',
  promise: 'They promised something',
  chase: 'I chased them',
}
const outcomes: Record<NonNullable<Contact['outcome']>, string> = {
  rejected: 'They said no',
  partial: 'They offered part of it',
  accepted: 'They accepted it',
}

interface Props {
  title: string
  contact?: Contact
  routes: Route[]
  today: string
  onSave: (fields: Fields) => Promise<void>
  onCancel: () => void
}

export function ContactForm({ title, contact, routes, today, onSave, onCancel }: Props) {
  const [type, setType] = useState<Contact['type']>(contact?.type ?? 'reply')
  const { isBusy, problem, attempt } = useAttempt()

  function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '').trim()
    void attempt(() =>
      onSave({
        level: text('level'),
        type,
        date: text('date'),
        channel: text('channel') as Contact['channel'],
        ...(type === 'reply' && { outcome: text('outcome') as Contact['outcome'] }),
        ...(form.has('final') && { final: true }),
        ...(text('reference') && { reference: text('reference') }),
        ...(text('note') && { note: text('note') }),
      }),
    )
  }

  return (
    <form className="wide contact-form" onSubmit={save} aria-label={title}>
      <label>
        What happened
        <select value={type} onChange={({ target }) => setType(target.value as Contact['type'])}>
          {Object.entries(types).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Who with
        <select name="level" defaultValue={contact?.level}>
          <option value="company">The company</option>
          {routes.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Day
        <input type="date" name="date" max={today} defaultValue={contact?.date ?? today} required />
      </label>
      <label>
        How
        <select name="channel" defaultValue={contact?.channel ?? 'email'}>
          {Object.entries(channels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {type === 'reply' && (
        <>
          <label>
            Their answer
            <select name="outcome" defaultValue={contact?.outcome}>
              {Object.entries(outcomes).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="check">
            <input type="checkbox" name="final" defaultChecked={contact?.final} />
            It says this is their final response, or it's a deadlock letter
          </label>
        </>
      )}
      <label>
        Reference number
        <input name="reference" defaultValue={contact?.reference} maxLength={60} />
      </label>
      <label className="full">
        Notes
        <textarea name="note" defaultValue={contact?.note} rows={3} maxLength={4000} />
      </label>
      {problem && (
        <p className="full" role="alert">
          {problem}
        </p>
      )}
      <div className="full buttons">
        <button disabled={isBusy}>Save</button>
        <button type="button" className="quiet" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
