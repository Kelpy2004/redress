import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { CaseFile } from './case-file.jsx'

afterEach(() => vi.unstubAllGlobals())

const bankCase = (extra = {}) => ({
  case: {
    _id: 'c1',
    status: 'open',
    sector: 'banking',
    title: 'Duplicate charge',
    company: 'Example Bank',
    description: 'Charged twice.',
    desiredOutcome: 'refund',
    events: [],
    ...extra,
  },
  nextStep: {
    level: 'company',
    title: 'Review RBI Ombudsman eligibility',
    basis: '',
    ladder: [
      { level: 'company', name: 'Company', opens: '2026-12-01', closes: null },
      { level: 'ombudsman', name: 'RBI Ombudsman', opens: null, closes: null },
      { level: 'commission', name: 'Consumer commission', opens: null, closes: null },
    ],
  },
})

it('asks on the case page for the dates its ladder is missing and saves them', async () => {
  const fetch = vi.fn(async () => Response.json({ case: {} }))
  vi.stubGlobal('fetch', fetch)
  const reload = vi.fn()
  render(<CaseFile record={bankCase()} reload={reload} />)

  fireEvent.change(screen.getByLabelText('When the problem happened'), {
    target: { value: '2026-11-28' },
  })
  fireEvent.change(screen.getByLabelText('Days the bank has to reply'), {
    target: { value: '30' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Complete the ladder' }))

  await waitFor(() => expect(reload).toHaveBeenCalled())
  const [path, request] = fetch.mock.calls[0]
  expect(path).toBe('/api/cases/c1')
  expect(request.method).toBe('PATCH')
  expect(JSON.parse(request.body)).toEqual({ causeDate: '2026-11-28', bankWaitDays: 30 })
})

it('downloads the last filing day as a calendar file', async () => {
  const record = bankCase({ causeDate: '2026-11-28', bankWaitDays: 30 })
  record.nextStep = {
    ...record.nextStep,
    deadline: '2027-03-02',
    deadlineFor: 'RBI Ombudsman',
    daysLeft: 80,
    ready: true,
  }
  let saved
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: (blob) => {
      saved = blob
      return 'blob:calendar'
    },
    revokeObjectURL: () => {},
  })
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {
    expect(this.download).toBe('redress-last-day-2027-03-02.ics')
    expect(this.href).toBe('blob:calendar')
  })
  render(<CaseFile record={record} />)
  fireEvent.click(screen.getByRole('button', { name: 'Add the last day to my calendar' }))
  expect(click).toHaveBeenCalledOnce()
  expect(saved.type).toBe('text/calendar')
  expect(await saved.text()).toContain('SUMMARY:Last day for the RBI Ombudsman: Duplicate charge')
  click.mockRestore()
})

it('asks for nothing once the case has both dates', () => {
  render(<CaseFile record={bankCase({ causeDate: '2026-11-28', bankWaitDays: 30 })} />)
  expect(screen.queryByRole('button', { name: 'Complete the ladder' })).not.toBeInTheDocument()
})
