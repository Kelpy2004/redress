import type { Pack } from '@redress/rules/packs'
import { sectorsOf, slugOf } from './regions.ts'
import { sectorNames } from './words.ts'

export function GuideList({ packs }: { packs: Pack[] }) {
  return (
    <dl className="guide-list">
      {packs.map(({ name, countries }) => (
        <div key={name}>
          <dt>{name}</dt>
          {sectorsOf(countries[0]!, packs).map((sector) => (
            <dd key={sector}>
              <a href={`/guides/${slugOf(name)}/${sector}/`}>{sectorNames[sector]}</a>
            </dd>
          ))}
        </div>
      ))}
    </dl>
  )
}
