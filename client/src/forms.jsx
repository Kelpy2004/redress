import { createContext, useContext, useId, useState } from 'react'

import { sectors, types, levels, channels, outcomes, todayInIndia } from './case-labels.js'

const Errors = createContext({})

export function Field({ name, label, options, area = false, hint, ...props }) {
  const id = useId()
  const errors = useContext(Errors)
  const message = errors[name] || errors['initialEvent.' + name]
  const describedBy = [hint && id + '-hint', message && id + '-error'].filter(Boolean).join(' ')
  const inputProps = {
    ...props,
    id,
    name,
    'aria-invalid': message ? true : undefined,
    'aria-describedby': describedBy || undefined,
  }
  return (
    <div className={area ? 'field wide' : 'field'}>
      <label htmlFor={id}>{label}</label>
      {options ? (
        <select {...inputProps}>
          {Object.entries(options).map(([key, text]) => (
            <option key={key} value={key}>
              {text}
            </option>
          ))}
        </select>
      ) : area ? (
        <textarea rows="3" {...inputProps} />
      ) : (
        <input {...inputProps} />
      )}
      {hint && <small id={id + '-hint'}>{hint}</small>}
      {message && (
        <strong id={id + '-error'} className="error">
          {message}
        </strong>
      )}
    </div>
  )
}

export function Form({ children, submit, button, secondary }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  async function send(e) {
    e.preventDefault()
    const values = Object.fromEntries(new FormData(e.currentTarget))
    setBusy(true)
    setError(null)
    try {
      await submit(values)
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={send}>
      <Errors.Provider value={error?.fields || {}}>
        <fieldset disabled={busy}>
          {children}
          {error && (
            <p role="alert" className="error">
              {error.message} {error.fields?.request}
            </p>
          )}
          <div className="buttons">
            <button>{busy ? 'Saving…' : button}</button>
            {secondary}
          </div>
        </fieldset>
      </Errors.Provider>
    </form>
  )
}

export function CaseForm({ complaint, save, cancel }) {
  const [sector, setSector] = useState(complaint?.sector || 'banking')
  async function submit({ date, reference, channel, ...fields }) {
    for (const key of ['amountInr', 'bankWaitDays']) {
      if (fields[key]) fields[key] = Number(fields[key])
      else if (key === 'bankWaitDays') fields[key] = null
      else delete fields[key]
    }
    fields.causeDate ||= null
    if (!complaint && date)
      fields.initialEvent = { type: 'filed', level: 'company', date, channel, reference }
    await save(fields)
  }
  return (
    <Form submit={submit} button={complaint ? 'Save changes' : 'Open case'} secondary={cancel}>
      <h2 className="form-title">Case details</h2>
      <div className="grid">
        <Field
          name="title"
          label="Case title"
          required
          maxLength={160}
          defaultValue={complaint?.title}
        />
        <Field
          name="company"
          label="Company"
          required
          maxLength={160}
          defaultValue={complaint?.company}
        />
        <Field
          name="sector"
          label="Sector"
          options={sectors}
          value={sector}
          onChange={(e) => setSector(e.target.value)}
        />
        <Field
          name="desiredOutcome"
          label="Outcome wanted"
          options={outcomes}
          defaultValue={complaint?.desiredOutcome}
        />
        <Field
          name="amountInr"
          label="Amount at stake (₹)"
          type="number"
          step="1"
          min="0"
          defaultValue={complaint?.amountInr}
        />
        <Field
          name="description"
          label="What happened?"
          area
          required
          maxLength={8000}
          defaultValue={complaint?.description}
          hint="Keep card, account and Aadhaar numbers out of this file."
        />
      </div>
      {!complaint && (
        <>
          <h2 className="form-title">First contact</h2>
          <div className="grid">
            <Field
              name="date"
              label="Company received complaint on"
              type="date"
              required
              defaultValue={todayInIndia()}
            />
            <Field name="channel" label="Contact channel" options={channels} />
            <Field name="reference" label="Ticket or reference number" maxLength={200} />
          </div>
        </>
      )}
      <details className="filing-inputs" open={!!(complaint?.causeDate || complaint?.bankWaitDays)}>
        <summary>
          Filing dates <small>Optional</small>
        </summary>
        <div className="grid">
          <Field
            name="causeDate"
            label="Cause of action date"
            type="date"
            defaultValue={complaint?.causeDate?.slice(0, 10)}
            hint="Use the date the grounds for the claim arose."
          />
          {sector === 'banking' && (
            <Field
              name="bankWaitDays"
              label="Confirmed response period (days)"
              type="number"
              min="30"
              max="3650"
              defaultValue={complaint?.bankWaitDays}
              hint="Use the applicable RBI, NPCI or card-network period, at least 30 days. Leave blank if unsure."
            />
          )}
        </div>
      </details>
    </Form>
  )
}

export function EventForm({ event, save, cancel }) {
  const [type, setType] = useState(event?.type || 'follow_up')
  return (
    <Form
      button={event ? 'Save contact' : 'Add contact'}
      secondary={cancel}
      submit={(values) =>
        save({ ...values, promisedBy: values.promisedBy || null, outcome: values.outcome || null })
      }
    >
      <div className="grid">
        <Field
          name="type"
          label="Contact type"
          options={types}
          value={type}
          onChange={(e) => setType(e.target.value)}
        />
        <Field
          name="date"
          label="Contact date"
          type="date"
          required
          defaultValue={event?.date.slice(0, 10) || todayInIndia()}
        />
        <Field name="level" label="Contacted" options={levels} defaultValue={event?.level} />
        <Field name="channel" label="Channel" options={channels} defaultValue={event?.channel} />
        <Field
          name="reference"
          label="Reference number"
          defaultValue={event?.reference}
          maxLength={200}
        />
        {type === 'promise' && (
          <Field
            name="promisedBy"
            label="Promised by"
            type="date"
            required
            defaultValue={event?.promisedBy?.slice(0, 10)}
          />
        )}
        {type === 'reply' && (
          <Field
            name="outcome"
            label="Reply outcome"
            options={{
              '': 'Acknowledgement only',
              rejected: 'Rejected or unsatisfactory',
              partial: 'Partial and unsatisfactory',
              accepted: 'Accepted',
            }}
            defaultValue={event?.outcome || ''}
          />
        )}
        <Field name="note" label="Contact notes" area maxLength={4000} defaultValue={event?.note} />
      </div>
    </Form>
  )
}
