import { readdirSync, readFileSync } from 'node:fs'
import { parse } from 'yaml'
import { z } from 'zod'
import { periodPattern } from './dates.ts'

export const sectors = [
  'banking',
  'payments',
  'insurance',
  'telecom',
  'energy',
  'ecommerce',
  'airline',
  'other',
] as const

const period = z.string().regex(periodPattern, 'Write a period like "8 weeks".')
const country = z.string().regex(/^[A-Z]{2}$/)

export const rule = z.strictObject({
  // the rule covers complaints made on or after this date
  complaintsFrom: z.iso.date().optional(),
  // some schemes only count a written complaint
  clock: z.enum(['complaint', 'written']).default('complaint'),
  // how long the company has, or "ask" when only the person can find out
  wait: z.union([period, z.literal('ask')]).optional(),
  // which reply opens the route before the wait is over
  opensOn: z.enum(['reply', 'finalReply']).optional(),
  closes: z
    .array(
      z.strictObject({
        within: period,
        // counted from the latest of these
        of: z.array(z.enum(['opening', 'waitEnd', 'lastContact', 'reply', 'cause'])).min(1),
        // complaining to the company in time ends this limit
        stoppedBy: z.literal('complaint').optional(),
      }),
    )
    .default([]),
})

const route = z.strictObject({
  id: z.string(),
  name: z.string(),
  sectors: z.array(z.enum(sectors)).min(1),
  // only when the company is in another country covered by the pack
  crossBorder: z.boolean().default(false),
  portal: z.url(),
  note: z.string(),
  rules: z.array(rule).min(1),
  source: z.strictObject({
    url: z.url(),
    // wording check-sources looks for on the page
    mentions: z.array(z.string()).min(1),
    checkedOn: z.iso.date(),
  }),
})

const pack = z.strictObject({
  name: z.string(),
  countries: z.array(country).min(1),
  holidays: z.array(z.iso.date()).default([]),
  routes: z.array(route).min(1),
})

export type Rule = z.infer<typeof rule>

const folder = new URL('../packs/', import.meta.url)

export const packs = readdirSync(folder).map((file) =>
  pack.parse(parse(readFileSync(new URL(file, folder), 'utf8'))),
)

export const packRoutes = packs.flatMap(({ holidays, routes }) =>
  routes.map((route) => ({ ...route, holidays })),
)
export type PackRoute = (typeof packRoutes)[number]
