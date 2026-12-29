import type { SubmitEvent } from 'react'
import type { Desk } from '../desk.ts'
import { readDeviceId } from '../words.ts'
import { DeviceId } from './device-id.tsx'
import { useAttempt } from './hooks.ts'

export function Devices({ desk }: { desk: Desk }) {
  const { isBusy, problem, attempt } = useAttempt()
  const others = desk.devices.filter(({ id }) => id !== desk.me.id)
  return (
    <>
      <h1>Your devices</h1>
      <section>
        <h2 className="section-title">This device</h2>
        <DeviceId id={desk.me.id} />
        <p>Someone who shares a case with you needs this id too.</p>
      </section>
      {others.length > 0 && (
        <section>
          <h2 className="section-title">Linked devices</h2>
          <ul className="people">
            {others.map(({ id, name }) => (
              <li key={id}>
                <span>
                  <b>{name ?? 'Unnamed device'}</b> <small>{id.slice(0, 4)}</small>
                </span>
                <button
                  className="link danger"
                  disabled={isBusy}
                  onClick={() => {
                    if (confirm("Remove this device from every case? It can't be linked again.")) {
                      void attempt(() => desk.unlink(id))
                    }
                  }}
                >
                  Remove from all cases
                </button>
              </li>
            ))}
          </ul>
          <p>A removed device keeps what it already has. It gets nothing written after that.</p>
        </section>
      )}
      {problem && <p role="alert">{problem}</p>}
      {desk.canAdd && (
        <AddDevice
          title="Link a device"
          label="Its name"
          onAdd={(id, name) => desk.link(id, name)}
        />
      )}
      <section>
        <h2 className="section-title">Erase this device</h2>
        <p>
          This deletes the keys and every case from this browser. Your other devices keep theirs. If
          you have no other device, you need the recovery code to get back in.
        </p>
        <button className="link danger" onClick={() => void erase(desk)}>
          Erase this device
        </button>
      </section>
    </>
  )
}

async function erase(desk: Desk) {
  if (!confirm('Erase the keys and every case from this browser?')) return
  await desk.erase()
  location.assign('/cases/')
}

interface AddProps {
  title: string
  label: string
  onAdd: (id: string, name: string) => Promise<void>
}

export function AddDevice({ title, label, onAdd }: AddProps) {
  const { isBusy, problem, attempt } = useAttempt()
  function add(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const typed = new FormData(form)
    void attempt(async () => {
      await onAdd(readDeviceId(String(typed.get('id'))), String(typed.get('name')))
      form.reset()
    })
  }
  return (
    <section>
      <h2 className="section-title">{title}</h2>
      <form onSubmit={add} aria-label={title}>
        <label>
          The id on its screen
          <input name="id" autoComplete="off" spellCheck={false} required />
        </label>
        <label>
          {label}
          <input name="name" autoComplete="off" required maxLength={60} />
        </label>
        {problem && <p role="alert">{problem}</p>}
        <button disabled={isBusy}>{title}</button>
      </form>
    </section>
  )
}
