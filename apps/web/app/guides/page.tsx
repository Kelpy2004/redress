import { packs } from '@redress/rules/packs'
import type { Metadata } from 'next'
import { GuideList } from '../../src/guide-list.tsx'

export const metadata: Metadata = { title: 'Complaint guides by country' }

export default function Guides() {
  return (
    <div className="shell page">
      <h1>Where can a complaint go next?</h1>
      <p className="lede">Pick where you live and what the complaint is about.</p>
      <GuideList packs={packs} />
    </div>
  )
}
