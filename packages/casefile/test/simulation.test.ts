import { describe, expect, it } from 'vitest'
import { type Kind, simulate } from './simulate.ts'

const seeds = Array.from({ length: 30 }, (_, i) => i + 1)

describe.each<Kind>(['honest', 'careless', 'hostile'])('with a server that is %s', (kind) => {
  it('keeps every promise in 30 random runs', async () => {
    for (const seed of seeds) {
      const { problems } = await simulate(seed, kind)
      expect({ seed, problems }).toEqual({ seed, problems: [] })
    }
  }, 60_000)
})

it('does the same again for the same seed', async () => {
  const [once, twice] = [await simulate(7, 'honest'), await simulate(7, 'honest')]
  expect(twice).toEqual(once)
})
