import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import App from './App.jsx'
import { CaseFile } from './case-file.jsx'

afterEach(() => {
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

it('shows the server message when sign-in fails', async () => {
  window.history.replaceState(null, '', '#/login')
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path) =>
      Response.json(
        {
          error: {
            message: path.endsWith('/login') ? 'Incorrect email or password.' : 'Please sign in.',
          },
        },
        { status: 401 },
      ),
    ),
  )
  render(<App />)
  fireEvent.change(await screen.findByLabelText('Email'), {
    target: { value: 'mira@example.test' },
  })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'incorrect' } })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password.')
})
it('shows the landing page and a retry when the API answers with an empty error', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('', { status: 500 })),
  )
  render(<App />)
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'The server could not be reached. Check your connection and try again.',
  )
  expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  expect(
    screen.getByRole('heading', { level: 1, name: /every complaint has a ladder/i }),
  ).toBeInTheDocument()
})
it('renders the sign-in page without a duplicate React key', async () => {
  window.history.replaceState(null, '', '#/login')
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ error: { message: 'Please sign in.' } }, { status: 401 })),
  )
  const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
  render(<App />)
  await screen.findByLabelText('Email')
  expect(errors.mock.calls.filter(([message]) => /same key/.test(message))).toEqual([])
  errors.mockRestore()
})

it('skips past the header to the page content without changing the route', async () => {
  window.history.replaceState(null, '', '#/login')
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ error: { message: 'Please sign in.' } }, { status: 401 })),
  )
  render(<App />)
  fireEvent.click(await screen.findByRole('link', { name: 'Skip to content' }))
  expect(document.activeElement).toBe(screen.getByRole('main'))
  expect(window.location.hash).toBe('#/login')
})
const signedInWith = (totals) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path) =>
      Response.json(
        path.endsWith('/me')
          ? { user: { name: 'Mira' } }
          : {
              totals: { open: 0, escalated: 0, resolved: 0, abandoned: 0, atStake: 0, ...totals },
              actions: [],
              recent: [],
            },
      ),
    ),
  )
it('tells a user with no cases to open one rather than saying nothing is due', async () => {
  signedInWith({ recovered: 0 })
  render(<App />)
  expect(await screen.findByText(/no cases yet/i)).toBeInTheDocument()
  expect(screen.queryByText(/nothing is due today/i)).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Open a case' })).toHaveAttribute('href', '#/new')
})
it('says nothing is due when there are cases but none needs action', async () => {
  signedInWith({ open: 2, atStake: 5000 })
  render(<App />)
  expect(await screen.findByText(/no follow-ups due/i)).toBeInTheDocument()
  expect(screen.getAllByText(/nothing is due today/i).length).toBeGreaterThan(0)
})
it('opens a sample account from the landing page and says it is one', async () => {
  const fetch = vi.fn(async (path) => {
    if (path.endsWith('/me'))
      return Response.json({ error: { message: 'Please sign in.' } }, { status: 401 })
    if (path.endsWith('/sample')) {
      return Response.json(
        { user: { name: 'Sample user', sample: true, expiresAt: '2026-12-13T09:00:00.000Z' } },
        { status: 201 },
      )
    }
    return Response.json({
      totals: { open: 5, escalated: 0, resolved: 1, abandoned: 0, atStake: 32728, recovered: 1499 },
      actions: [],
      recent: [],
    })
  })
  vi.stubGlobal('fetch', fetch)
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Try a sample account' }))
  expect(await screen.findByText(/you are in a sample account/i)).toBeInTheDocument()
  expect(fetch).toHaveBeenCalledWith(
    '/api/auth/sample',
    expect.objectContaining({ method: 'POST' }),
  )
  expect(screen.getByRole('button', { name: 'Sign out and open your own' })).toBeInTheDocument()
})
it('marks only the contact logged after the page opened as fresh', () => {
  const contact = (id, reference) => ({
    _id: id,
    type: 'follow_up',
    level: 'company',
    channel: 'email',
    date: '2026-12-01T00:00:00.000Z',
    reference,
  })
  const record = (events) => ({
    case: { _id: '1', status: 'resolved', sector: 'other', title: 'Late refund', events },
    nextStep: { level: 'company', title: 'Case closed', basis: '', ladder: [] },
  })
  const { rerender } = render(<CaseFile record={record([contact('a', 'T-1')])} />)
  rerender(<CaseFile record={record([contact('a', 'T-1'), contact('b', 'T-2')])} />)
  expect(screen.getByText('Ref. T-1').closest('li')).not.toHaveClass('fresh')
  expect(screen.getByText('Ref. T-2').closest('li')).toHaveClass('fresh')
})

it('reads the next step as an instruction and drafts the escalation for the portal', () => {
  render(
    <CaseFile
      record={{
        case: {
          _id: '1',
          status: 'open',
          sector: 'banking',
          title: 'Duplicate charge',
          company: 'Example Bank',
          description: 'Charged twice.',
          desiredOutcome: 'refund',
          amountInr: 650,
          events: [],
        },
        nextStep: {
          level: 'company',
          title: 'Review RBI Ombudsman eligibility',
          basis: 'Confirm the response period.',
          opens: '2026-12-31',
          ready: true,
          deadline: '2027-04-03',
          deadlineFor: 'RBI Ombudsman',
          daysLeft: 10,
          source: 'https://rbi.org.in/',
          brokenPromise: null,
          ladder: [
            { level: 'company', name: 'Company', opens: '2026-12-01', closes: null },
            {
              level: 'ombudsman',
              name: 'RBI Ombudsman',
              opens: '2026-12-31',
              closes: '2027-04-03',
              portal: 'https://cms.rbi.org.in/',
            },
            { level: 'commission', name: 'Consumer commission', opens: null, closes: null },
          ],
        },
      }}
    />,
  )
  expect(
    screen.getByRole('heading', { name: 'You can escalate to the RBI Ombudsman now.' }),
  ).toBeInTheDocument()
  expect(screen.getByText(/3 Apr 2027, 10 days from today/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Read the rule' })).toHaveAttribute(
    'href',
    'https://rbi.org.in/',
  )
  fireEvent.click(screen.getByRole('button', { name: 'Draft my escalation' }))
  expect(screen.getByRole('textbox').value).toMatch(/^To: RBI Ombudsman\n/)
  expect(screen.getByRole('link', { name: /open the rbi ombudsman portal/i })).toHaveAttribute(
    'href',
    'https://cms.rbi.org.in/',
  )
})
