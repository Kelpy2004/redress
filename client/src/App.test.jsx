import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App.jsx'

afterEach(() => vi.unstubAllGlobals())

describe('App', () => {
  it('shows whether the database is connected', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ status: 'ok', database: 'connected' })),
    )

    render(<App />)

    expect(await screen.findByRole('status')).toHaveTextContent('API up, database connected.')
  })

  it('tells the developer how to start the API when it cannot be reached', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    )

    render(<App />)

    expect(await screen.findByText(/API unreachable/)).toBeInTheDocument()
  })
})
