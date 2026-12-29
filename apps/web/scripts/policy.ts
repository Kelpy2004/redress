import { createHash } from 'node:crypto'

const inlineScript = /<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g

// Only this site's own scripts run and only this site is contacted, so a script that got in from
// somewhere else can't read the keys or send anything away.
export function withPolicy(page: string) {
  const hashes = new Set(
    Array.from(page.matchAll(inlineScript), ([, script]) => {
      return `'sha256-${createHash('sha256').update(script!).digest('base64')}'`
    }),
  )
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'wasm-unsafe-eval' ${[...hashes].join(' ')}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')
  const charset = '<meta charSet="utf-8"/>'
  const meta = `<meta http-equiv="content-security-policy" content="${policy};"/>`
  return page.replace(charset, () => charset + meta)
}
