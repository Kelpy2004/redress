import type { Pack, Sector } from '@redress/rules/packs'
import { countryName, sectorNames } from './words.ts'

export const slugOf = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, '-')

export const packOf = (country: string, packs: Pack[]) =>
  packs.find(({ countries }) => countries.includes(country))!

export function sectorsOf(country: string, packs: Pack[]) {
  const covered = new Set(packOf(country, packs).routes.flatMap(({ sectors }) => sectors))
  return (Object.keys(sectorNames) as Sector[]).filter((sector) => covered.has(sector))
}

export const countriesOf = (packs: Pack[]) =>
  packs
    .flatMap(({ countries }) => countries)
    .map((code) => ({ code, name: countryName(code) }))
    .sort((a, b) => a.name.localeCompare(b.name))

const withArticle = new Set(['GB', 'US', 'NL'])
export const inCountry = (code: string) => (withArticle.has(code) ? 'the ' : '') + countryName(code)
