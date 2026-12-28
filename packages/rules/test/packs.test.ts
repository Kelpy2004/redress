import { expect, it } from 'vitest'
import { packs } from '../src/packs.ts'

const routes = packs.flatMap((pack) => pack.routes)

it('gives every route its own id', () => {
  expect(new Set(routes.map((r) => r.id)).size).toBe(routes.length)
})

it('lists public holidays for a year past the last check wherever business days count', () => {
  const counting = packs.filter((pack) =>
    pack.routes.some((r) => r.rules.some((rule) => rule.wait?.includes('business'))),
  )
  expect(counting.map((pack) => pack.name)).toEqual(['United Kingdom'])
  for (const pack of counting) {
    const checked = pack.routes.map((r) => r.source.checkedOn).sort()
    const yearLater = Temporal.PlainDate.from(checked.at(-1)!).add({ years: 1 }).toString()
    expect(pack.holidays.at(-1)! > yearLater).toBe(true)
  }
})
