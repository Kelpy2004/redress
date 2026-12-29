import '@fontsource-variable/overpass'
import './globals.css'
import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'

export const metadata: Metadata = {
  title: { default: 'Redress: find out where your complaint can go next', template: '%s, Redress' },
  description:
    'Every ombudsman and regulator you can take a complaint to, the day each one opens and the last day to file.',
  icons: { icon: '/icon.svg' },
}
export const viewport: Viewport = { themeColor: '#ffffff' }

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <header className="shell bar">
          <a className="brand" href="/">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M2 21h6v-5h6v-6h8" />
            </svg>
            Redress
          </a>
          <nav aria-label="Main">
            <a href="/guides/">Guides</a>
            <a href="/cases/">Your cases</a>
          </nav>
        </header>
        <main id="main" tabIndex={-1}>
          {children}
        </main>
        <footer className="shell">
          <p>
            Redress explains public rules and gives the source of each one. It isn't legal advice,
            and it doesn't file for you.
          </p>
        </footer>
      </body>
    </html>
  )
}
