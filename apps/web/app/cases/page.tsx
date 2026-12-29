import { packs } from '@redress/rules/packs'
import type { Metadata } from 'next'
import { CasesOnDevice } from '../../src/cases/on-device.tsx'

export const metadata: Metadata = { title: 'Your cases' }

export default function Cases() {
  return (
    <div className="shell page">
      <CasesOnDevice packs={packs} />
    </div>
  )
}
