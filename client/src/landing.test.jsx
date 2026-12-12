import { render } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { Landing } from './landing.jsx'

// Motion reports a last value when a running animation is stopped, and jsdom never runs one, so
// stand in for it: every figure is in view and stopping it sends one more update.
vi.mock('motion/react', async (importOriginal) => ({
  ...(await importOriginal()),
  useInView: () => true,
  animate: (_from, to, { onUpdate }) => ({ stop: () => onUpdate(to) }),
}))

it('leaves the landing page cleanly while its figures are still counting up', () => {
  const { unmount } = render(<Landing onSignIn={() => {}} />)
  expect(() => unmount()).not.toThrow()
})
