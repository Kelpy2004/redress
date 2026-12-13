import { render } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { Landing } from './landing.jsx'

// jsdom never runs motion, so fake it: always in view, stop() sends one more update
vi.mock('motion/react', async (importOriginal) => ({
  ...(await importOriginal()),
  useInView: () => true,
  animate: (_from, to, { onUpdate }) => ({ stop: () => onUpdate(to) }),
}))

it('leaves the landing page cleanly while its figures are still counting up', () => {
  const { unmount } = render(<Landing onSignIn={() => {}} />)
  expect(() => unmount()).not.toThrow()
})
