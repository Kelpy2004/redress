'use client'

import './temporal.ts'
import type { Pack, Sector } from '@redress/rules/packs'
import { useState } from 'react'
import { type Complaint, routesOf } from './complaint.ts'
import { Lanes } from './lanes.tsx'
import { nextStep } from './next-step.ts'
import { countriesOf, inCountry, sectorsOf } from './regions.ts'
import { useToday } from './today.ts'
import { companies, displayDate } from './words.ts'

interface Props {
  packs: Pack[]
  country?: string
  sector?: Sector
}

const theCompany: Record<Sector, string> = {
  banking: 'the bank',
  payments: 'the payment company',
  insurance: 'the insurer',
  telecom: 'the provider',
  energy: 'the supplier',
  ecommerce: 'the shop',
  airline: 'the airline',
  other: 'the company',
}

export function Finder({
  packs,
  country: startCountry = 'GB',
  sector: startSector = 'telecom',
}: Props) {
  const today = useToday()
  const [country, setCountry] = useState(startCountry)
  const [companyCountry, setCompanyCountry] = useState(startCountry)
  const [wantedSector, setSector] = useState<Sector>(startSector)
  const [pickedDate, setDate] = useState<string>()

  const countries = countriesOf(packs)
  const sectors = sectorsOf(country, packs)
  const sector = sectors.includes(wantedSector) ? wantedSector : sectors[0]!
  // two weeks ago, so the first thing you see is a wait that has started
  const date =
    pickedDate ?? (today && Temporal.PlainDate.from(today).subtract({ days: 14 }).toString())

  return (
    <section className="finder">
      <p className="sentence">
        I live in{' '}
        <select
          aria-label="Country you live in"
          value={country}
          onChange={({ target }) => {
            setCountry(target.value)
            setCompanyCountry(target.value)
          }}
        >
          {countries.map(({ code }) => (
            <option key={code} value={code}>
              {inCountry(code)}
            </option>
          ))}
        </select>
        . On{' '}
        <span className="date-word">
          {date ? displayDate(date) : 'a recent day'}
          <input
            key={today}
            type="date"
            aria-label="Day you complained"
            defaultValue={date ?? undefined}
            min="2000-01-01"
            max={today ?? undefined}
            required
            onChange={({ target }) => target.validity.valid && setDate(target.value)}
          />
        </span>{' '}
        I complained to{' '}
        <select
          aria-label="Kind of company"
          value={sector}
          onChange={({ target }) => setSector(target.value as Sector)}
        >
          {sectors.map((name) => (
            <option key={name} value={name}>
              {companies[name]}
            </option>
          ))}
        </select>{' '}
        in{' '}
        <select
          aria-label="Country of the company"
          value={companyCountry}
          onChange={({ target }) => setCompanyCountry(target.value)}
        >
          {countries.map(({ code }) => (
            <option key={code} value={code}>
              {inCountry(code)}
            </option>
          ))}
        </select>
        .
      </p>
      {today && date && (
        <Answer
          packs={packs}
          today={today}
          complaint={{
            title: '',
            company: theCompany[sector],
            country,
            companyCountry,
            sector,
            currency: 'EUR',
            names: {},
            contacts: [{ id: '', by: '', level: 'company', type: 'filed', channel: 'email', date }],
          }}
        />
      )}
    </section>
  )
}

function Answer({
  packs,
  today,
  complaint,
}: {
  packs: Pack[]
  today: string
  complaint: Complaint
}) {
  const routes = routesOf(complaint, today, packs)
  const { tone, headline, detail } = nextStep(complaint, routes, today)
  const { country, companyCountry, sector, contacts } = complaint
  const start = new URLSearchParams({ country, companyCountry, sector, date: contacts[0]!.date })
  return (
    <div className="answer" aria-live="polite">
      <div className="step" data-tone={tone}>
        <h2>{headline}</h2>
        <p>{detail}</p>
        <a className="button" href={`/cases/#new?${start}`}>
          Keep this case
        </a>
      </div>
      {routes.length > 0 && <Lanes routes={routes} complaint={contacts[0]!.date} today={today} />}
    </div>
  )
}
