import type { Pack, Sector } from '@redress/rules/packs'
import { type SubmitEvent, useState } from 'react'
import type { Complaint } from '../complaint.ts'
import type { Desk } from '../desk.ts'
import { countriesOf, packOf, sectorsOf } from '../regions.ts'
import { readMoney, sectorNames } from '../words.ts'
import { goTo, useAttempt } from './hooks.ts'

const currencies = [
  'EUR',
  'GBP',
  'INR',
  'USD',
  'CAD',
  'AUD',
  'NOK',
  'SEK',
  'DKK',
  'PLN',
  'CZK',
  'HUF',
  'RON',
  'ISK',
]
const usual: Record<string, string> = {
  'United Kingdom': 'GBP',
  India: 'INR',
  'United States': 'USD',
  Canada: 'CAD',
  Australia: 'AUD',
}

interface Props {
  desk: Desk
  packs: Pack[]
  today: string
  // what was already filled in on the public page
  start: URLSearchParams
}

export function NewCase({ desk, packs, today, start }: Props) {
  const [country, setCountry] = useState(start.get('country') ?? 'GB')
  const { isBusy, problem, attempt } = useAttempt()
  const countries = countriesOf(packs)
  const currency = usual[packOf(country, packs).name] ?? 'EUR'

  function add(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name)).trim()
    void attempt(async () => {
      const amount = text('amount') ? readMoney(text('amount'), text('currency')) : undefined
      if (amount === null) throw new Error('Write the amount like 1,250.50 or 1250.')
      const filed = text('date')
      const complaint: Complaint = {
        title: text('title'),
        company: text('company'),
        country,
        companyCountry: text('companyCountry'),
        sector: text('sector') as Sector,
        currency: text('currency'),
        ...(amount !== undefined && { amount }),
        ...(text('cause') && { cause: text('cause') }),
        contacts: filed
          ? [
              {
                id: crypto.randomUUID(),
                level: 'company',
                type: 'filed',
                channel: 'email',
                date: filed,
                by: desk.me.id,
              },
            ]
          : [],
        names: {},
      }
      const id = await desk.addCase(complaint)
      void desk.sync()
      goTo(id)
    })
  }

  return (
    <>
      <h1>Add a case</h1>
      <form className="wide" onSubmit={add} aria-label="Add a case">
        <label className="full">
          What went wrong
          <input name="title" placeholder="Charged twice for one ticket" required maxLength={120} />
        </label>
        <label>
          Company
          <input name="company" required maxLength={120} />
        </label>
        <label>
          What it does
          <select name="sector" key={country} defaultValue={start.get('sector') ?? undefined}>
            {sectorsOf(country, packs).map((sector) => (
              <option key={sector} value={sector}>
                {sectorNames[sector]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Where you live
          <select value={country} onChange={({ target }) => setCountry(target.value)}>
            {countries.map(({ code, name }) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Where the company is
          <select
            name="companyCountry"
            key={country}
            defaultValue={
              country === start.get('country') ? (start.get('companyCountry') ?? country) : country
            }
          >
            {countries.map(({ code, name }) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Day you complained to it
          <input
            type="date"
            name="date"
            max={today}
            defaultValue={start.get('date') ?? undefined}
          />
          <small>Leave it empty if you haven't yet.</small>
        </label>
        <label>
          Day the problem happened
          <input type="date" name="cause" max={today} />
          <small>Some last days are counted from it.</small>
        </label>
        <label>
          Amount
          <input name="amount" inputMode="decimal" placeholder="1,250.50" />
        </label>
        <label>
          Currency
          <select name="currency" key={currency} defaultValue={currency}>
            {currencies.map((code) => (
              <option key={code}>{code}</option>
            ))}
          </select>
        </label>
        {problem && (
          <p className="full" role="alert">
            {problem}
          </p>
        )}
        <button disabled={isBusy}>Add case</button>
      </form>
    </>
  )
}
