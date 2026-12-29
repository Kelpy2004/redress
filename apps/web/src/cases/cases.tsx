'use client'

import '../temporal.ts'
import type { Pack } from '@redress/rules/packs'
import { useState } from 'react'
import type { Desk } from '../desk.ts'
import { useToday } from '../today.ts'
import { CaseList } from './case-list.tsx'
import { CaseView } from './case-view.tsx'
import { Devices } from './devices.tsx'
import { useDesk, useOpening, usePlace } from './hooks.ts'
import { NewCase } from './new-case.tsx'
import { Setup, WaitForLink } from './setup.tsx'

export function Cases({ packs }: { packs: Pack[] }) {
  const opening = useOpening()
  const [started, setStarted] = useState<Desk | null>()
  if (opening.state === 'opening') return <p>Opening your cases</p>
  if (opening.state === 'elsewhere') {
    return (
      <>
        <h1>Your cases are open in another tab</h1>
        <p>This tab continues by itself when you close the other one.</p>
      </>
    )
  }
  if (opening.state === 'unsupported') {
    return (
      <>
        <h1>This browser can't encrypt your cases</h1>
        <p>Update it, or use a current version of Chrome, Edge, Firefox or Safari.</p>
      </>
    )
  }
  const desk = started === undefined ? opening.desk : started
  if (!desk) return <Setup shelf={opening.shelf} onReady={setStarted} />
  return <Workspace desk={desk} packs={packs} onBack={() => setStarted(null)} />
}

interface WorkspaceProps {
  desk: Desk
  packs: Pack[]
  onBack: () => void
}

function Workspace({ desk, packs, onBack }: WorkspaceProps) {
  useDesk(desk)
  const { name, query } = usePlace()
  const today = useToday()!
  if (!desk.cases.length && !desk.canAdd) return <WaitForLink desk={desk} onBack={onBack} />
  const file = desk.cases.find(({ id }) => id === name)
  let view = <CaseList desk={desk} packs={packs} today={today} />
  if (file) view = <CaseView key={file.id} desk={desk} file={file} packs={packs} today={today} />
  else if (name === 'devices') view = <Devices desk={desk} />
  else if (name === 'new') view = <NewCase desk={desk} packs={packs} today={today} start={query} />
  return (
    <>
      <div className="desk-bar">
        <nav aria-label="Your cases">
          <a href="#cases">Cases</a>
          <a href="#devices">Devices</a>
        </nav>
        <output>{statusText(desk)}</output>
      </div>
      {view}
    </>
  )
}

function statusText({ status, unsent }: Desk) {
  if (status === 'offline') {
    if (!unsent) return 'Offline. Everything is saved on this device.'
    const changes = unsent === 1 ? '1 change is' : `${unsent} changes are`
    return `Offline. ${changes} saved here and will be sent later.`
  }
  if (status === 'failed') return "The last check for changes didn't finish. It will try again."
  return unsent || status === 'syncing' ? 'Saving' : 'Saved.'
}
