import { packs, type Sector } from '@redress/rules/packs'
import type { Metadata } from 'next'
import { Finder } from '../../../../src/finder.tsx'
import { sectorsOf, slugOf } from '../../../../src/regions.ts'
import { displayDate, ruleInWords, sectorNames } from '../../../../src/words.ts'

interface Props {
  params: Promise<{ region: string; sector: Sector }>
}

export const dynamicParams = false

export const generateStaticParams = () =>
  packs.flatMap(({ name, countries }) =>
    sectorsOf(countries[0]!, packs).map((sector) => ({ region: slugOf(name), sector })),
  )

async function guideFor(params: Props['params']) {
  const { region, sector } = await params
  const pack = packs.find(({ name }) => slugOf(name) === region)!
  const place =
    pack.countries.length > 1 || pack.name.startsWith('United') ? `the ${pack.name}` : pack.name
  return { pack, sector, title: `${sectorNames[sector]} complaints in ${place}` }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { pack, sector, title } = await guideFor(params)
  const names = pack.routes.filter(({ sectors }) => sectors.includes(sector)).map((r) => r.name)
  return {
    title,
    description: `When you can go to ${names.join(' or ')}, and the last day to file.`,
  }
}

export default async function Guide({ params }: Props) {
  const { pack, sector, title } = await guideFor(params)
  const routes = pack.routes.filter(({ sectors }) => sectors.includes(sector))
  return (
    <div className="shell page">
      <p>
        <a href="/guides/">All guides</a>
      </p>
      <h1>{title}</h1>
      <ol className="guide-routes">
        {routes.map(({ id, name, rules, note, portal, source, crossBorder }) => (
          <li key={id}>
            <h2>{name}</h2>
            {crossBorder && <p>Only when the company is in another country from this list.</p>}
            {rules.toReversed().map((rule, i, newestFirst) => {
              const { opens, closes } = ruleInWords(rule)
              const replacedOn = newestFirst[i - 1]?.complaintsFrom
              return (
                <p key={rule.complaintsFrom ?? 'first'} className={replacedOn ? 'older' : 'rule'}>
                  {replacedOn && `For complaints before ${displayDate(replacedOn)}: `}
                  {opens} {closes}
                </p>
              )
            })}
            <p>{note}</p>
            <p className="guide-links">
              <a href={portal}>Where to file</a>
              <a href={source.url}>The rule</a>
              <span>Checked on {displayDate(source.checkedOn)}</span>
            </p>
          </li>
        ))}
      </ol>
      <Finder packs={packs} country={pack.countries[0]} sector={sector} />
    </div>
  )
}
