import { deviceFromCode, newRecoveryCode } from '@redress/casefile/device'
import { type SubmitEvent, useEffect, useState } from 'react'
import { Desk, type Shelf } from '../desk.ts'
import { DeviceId } from './device-id.tsx'
import { useAttempt } from './hooks.ts'

interface Props {
  shelf: Shelf
  onReady: (desk: Desk) => void
}

// so the browser doesn't clear the keys when the disk gets full
const keepStorage = () => void navigator.storage.persist()

export function Setup({ shelf, onReady }: Props) {
  const [way, setWay] = useState<'start' | 'restore' | null>(null)
  async function link() {
    keepStorage()
    onReady(await Desk.start(shelf, location.origin, null))
  }
  if (way === 'start') return <NewDesk shelf={shelf} onReady={onReady} />
  if (way === 'restore') return <Restore shelf={shelf} onReady={onReady} />
  return (
    <>
      <h1>Keep your case where only you can read it</h1>
      <p className="lede">
        Redress encrypts each case on this device. The server keeps a copy for your other devices
        and can't open it. There's no account and no password.
      </p>
      <div className="ways">
        <button onClick={() => setWay('start')}>Start on this device</button>
        <button className="quiet" onClick={() => void link()}>
          Link to my other device
        </button>
        <button className="quiet" onClick={() => setWay('restore')}>
          Use a recovery code
        </button>
      </div>
    </>
  )
}

function NewDesk({ shelf, onReady }: Props) {
  return (
    <SaveCode
      onSaved={async (code) => {
        keepStorage()
        onReady(await Desk.start(shelf, location.origin, (await deviceFromCode(code)).card))
      }}
    />
  )
}

function SaveCode({ onSaved }: { onSaved: (code: string) => Promise<void> }) {
  const [code, setCode] = useState<string>()
  const [typed, setTyped] = useState('')
  const { isBusy, problem, attempt } = useAttempt()
  useEffect(() => void newRecoveryCode().then(setCode), [])
  if (!code) return null
  const lastGroup = code.slice(-4)
  function save(event: SubmitEvent) {
    event.preventDefault()
    void attempt(async () => {
      if (typed.trim().toUpperCase() !== lastGroup) {
        throw new Error("Those aren't the last four characters. Check what you wrote down.")
      }
      await onSaved(code!)
    })
  }
  return (
    <>
      <h1>Write down your recovery code</h1>
      <p className="lede">
        It's the only way back to your cases if you lose every device. Nobody can reset it for you,
        so keep it on paper or in a password manager.
      </p>
      <p className="code" data-testid="recovery-code">
        {code.split('-').map((group, i) => (
          <span key={i}>{group}</span>
        ))}
      </p>
      <form onSubmit={save}>
        <label>
          The last four characters, to check you have it
          <input
            value={typed}
            onChange={({ target }) => setTyped(target.value)}
            autoComplete="off"
            required
          />
        </label>
        {problem && <p role="alert">{problem}</p>}
        <button disabled={isBusy}>I've saved it</button>
      </form>
    </>
  )
}

const checkEvery = 3000

export function WaitForLink({ desk, onBack }: { desk: Desk; onBack: () => void }) {
  useEffect(() => {
    const timer = setInterval(() => void desk.sync(), checkEvery)
    return () => clearInterval(timer)
  }, [desk])
  return (
    <>
      <h1>Type this id on your other device</h1>
      <DeviceId id={desk.me.id} />
      <p className="lede">
        There, open Devices and choose Link a device. Your cases show up here when that's done.
      </p>
      <p>
        Read the id from this screen, not from a message. That's what stops anyone from slipping in
        a device of their own.
      </p>
      {desk.status === 'offline' && <p role="alert">You're offline. Linking needs a connection.</p>}
      <button className="quiet" onClick={onBack}>
        Go back
      </button>
    </>
  )
}

function Restore({ shelf, onReady }: Props) {
  const [typed, setTyped] = useState('')
  const [code, setCode] = useState<string>()
  const { isBusy, problem, attempt } = useAttempt()
  if (code) {
    return (
      <>
        <p className="notice">
          Your old code is used up once your cases are back, so here is a new one.
        </p>
        <SaveCode
          onSaved={async (next) => {
            keepStorage()
            onReady(await Desk.restore(shelf, location.origin, code, next))
          }}
        />
      </>
    )
  }
  function check(event: SubmitEvent) {
    event.preventDefault()
    void attempt(async () => {
      await deviceFromCode(typed)
      setCode(typed)
    })
  }
  return (
    <>
      <h1>Get your cases back</h1>
      <p className="lede">
        This device gets every case the code opens. The devices you lost are locked out.
      </p>
      <form onSubmit={check}>
        <label>
          Recovery code
          <input
            className="code-input"
            value={typed}
            onChange={({ target }) => setTyped(target.value)}
            autoComplete="off"
            spellCheck={false}
            required
          />
        </label>
        {problem && <p role="alert">{problem}</p>}
        <button disabled={isBusy}>Continue</button>
      </form>
    </>
  )
}
