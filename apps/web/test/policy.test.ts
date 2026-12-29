import { expect, it } from 'vitest'
import { withPolicy } from '../scripts/policy.ts'

const page = withPolicy(
  '<html><head><meta charSet="utf-8"/><script src="/a.js"></script></head>' +
    '<body><script id="x">alert(1)</script></body></html>',
)

it('names the exact scripts written into a page, by their hash', () => {
  expect(page).toContain(
    "script-src 'self' 'wasm-unsafe-eval' 'sha256-bhHHL3z2vDgxUt0W3dWQOrprscmda2Y5pLsLg4GF+pI=';",
  )
})

it('comes before the first script, because a policy only covers what follows it', () => {
  expect(page.indexOf('content-security-policy')).toBeLessThan(page.indexOf('<script'))
  expect(page).toMatch(
    /^<html><head><meta charSet="utf-8"\/><meta http-equiv="content-security-policy"/,
  )
})
