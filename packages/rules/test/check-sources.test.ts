import { expect, it } from 'vitest'
import { missingPhrases, pageText } from '../src/sources.ts'

const page = pageText(`<script>const old = "4 weeks"</script>
  <p>A business has up to <strong>8&nbsp;weeks</strong>
  to reply.</p>`)

it('finds a phrase split by tags, line breaks and non-breaking spaces', () => {
  expect(missingPhrases(page, ['8 weeks', '8 weeks to reply'])).toEqual([])
})

it('reports a phrase the page no longer has', () => {
  expect(missingPhrases(page, ['6 months', '8 weeks'])).toEqual(['6 months'])
})

it('ignores text inside scripts', () => {
  expect(missingPhrases(page, ['4 weeks'])).toEqual(['4 weeks'])
})

it('does not find 8 weeks inside 18 weeks', () => {
  expect(missingPhrases('up to 18 weeks', ['8 weeks'])).toEqual(['8 weeks'])
})
