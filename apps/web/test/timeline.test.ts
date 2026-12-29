import type { Route } from '@redress/rules'
import { expect, it } from 'vitest'
import { timeline } from '../src/timeline.ts'

const route = (fields: Partial<Route>): Route => ({
  id: 'r',
  name: 'Ombudsman',
  portal: '',
  source: '',
  note: '',
  state: 'waiting',
  opens: '2026-07-01',
  closes: null,
  needs: [],
  rule: { clock: 'complaint', closes: [] },
  ...fields,
})

it('puts waiting, open and today in order on one axis', () => {
  const { today, lanes, ticks } = timeline(
    [route({ closes: '2026-10-01' })],
    '2026-05-01',
    '2026-06-01',
  )
  const { wait, open } = lanes[0]!
  expect(wait!.from).toBeGreaterThan(0)
  expect(wait!.from).toBeLessThan(today)
  expect(today).toBeLessThan(wait!.to)
  expect(open!.from).toBe(wait!.to)
  expect(open!.to).toBeLessThan(100)
  expect(open!.fades).toBe(false)
  expect(ticks.map(({ label }) => label)).toEqual(['May 2026', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct'])
})

it('lets a window without a last day, or with one years away, run off the axis', () => {
  const noEnd = timeline([route({})], '2026-05-01', '2026-06-01').lanes[0]!
  expect(noEnd.open).toMatchObject({ to: 100, fades: true })
  const farAway = timeline([route({ closes: '2032-05-01' })], '2026-05-01', '2026-06-01')
  expect(farAway.lanes[0]!.open).toMatchObject({ to: 100, fades: true })
  expect(farAway.ticks.length).toBeLessThanOrEqual(7)
})

it('draws a route that is always open from the start, and one with unknown dates not at all', () => {
  const always = route({ state: 'open', opens: null })
  const unknown = route({ state: 'unknown', opens: null })
  const { lanes } = timeline([always, unknown], undefined, '2026-06-01')
  expect(lanes[0]).toMatchObject({ wait: null, open: { from: 0, to: 100, fades: true } })
  expect(lanes[1]).toMatchObject({ wait: null, open: null })
})
