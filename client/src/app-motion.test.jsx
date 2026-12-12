import { render } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { Count } from './app-motion.jsx'

// Motion reports a last value when a running animation is stopped; see landing.test.jsx.
vi.mock('motion/react', async (importOriginal) => ({
  ...(await importOriginal()),
  useInView: () => true,
  animate: (_from, to, { onUpdate }) => ({ stop: () => onUpdate(to) }),
}))

it('leaves the case desk cleanly while a total is still counting up', () => {
  const { unmount } = render(<Count value={5} />)
  expect(() => unmount()).not.toThrow()
})
