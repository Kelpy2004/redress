import { useEffect, useRef, useState } from 'react'
import { animate, useInView, useReducedMotion } from 'motion/react'
import { ArrowUpRightIcon } from '@phosphor-icons/react'
import { api } from './api.js'
import { ExampleCase } from './example-case.jsx'
import { HeroBackdrop } from './hero-backdrop.jsx'
import { TicketDeck } from './ticket-deck.jsx'
import { sampleCards } from './tickets.js'

const figures = [
  {
    text: (
      <>
        <Figure to={3.68} decimals={2} suffix=" lakh" /> complaints reached the RBI Ombudsman in
        2025-26, 24% more than the year before. Failed digital payments and slow loan closures kept
        coming up.
      </>
    ),
    source: 'Moneylife',
    href: 'https://www.moneylife.in/article/digital-payment-failures-and-loan-closure-woes-drive-rbi-ombudsman-complaints-to-368-lakh/82351.html',
  },
  {
    text: (
      <>
        <Figure to={1.66} decimals={2} suffix=" lakh" /> refund grievances went to the National
        Consumer Helpline between April 2025 and July 2026, about one lakh of them about online
        shopping.
      </>
    ),
    source: 'Free Press Journal',
    href: 'https://www.freepressjournal.in/business/national-consumer-helpline-facilitates-over-105-crore-in-refunds-to-consumers-across-35-sectors',
  },
  {
    text: (
      <>
        <Figure to={105} prefix="₹" suffix=" crore" /> came back to consumers through the Helpline
        before anyone went to court.
      </>
    ),
    source: 'News On AIR',
    href: 'https://newsonair.gov.in/national-consumer-helpline-facilitates-refunds-of-more-than-105-cr-rupees-at-pre-litigation-stage/',
  },
  {
    text: (
      <>
        <Figure to={4000} suffix="+" /> IndiGo flights were cancelled in the first days of December
        2025, leaving lakhs of passengers chasing refunds.
      </>
    ),
    source: 'Khaleej Times',
    href: 'https://www.khaleejtimes.com/business/aviation/india-indigo-flight-cancellations-cause-timeline',
  },
]

// A figure counts up from zero the first time it scrolls into view. Screen readers get the
// final value only.
function Figure({ to, decimals = 0, prefix = '', suffix = '' }) {
  const ref = useRef(null)
  const seen = useInView(ref, { once: true, amount: 0.8 })
  const reduced = useReducedMotion()
  const style = { decimals, prefix, suffix }
  useEffect(() => {
    if (!seen || reduced) return
    // Stopping the animation on unmount sends one last update after React has cleared the ref,
    // so write to the node captured here.
    const node = ref.current
    const counting = animate(0, to, {
      duration: 1.6,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (n) => {
        node.textContent = formatFigure(n, { decimals, prefix, suffix })
      },
    })
    return () => counting.stop()
  }, [seen, reduced, to, decimals, prefix, suffix])
  return (
    <b>
      <span ref={ref} aria-hidden="true">
        {formatFigure(reduced ? to : 0, style)}
      </span>
      <span className="visually-hidden">{formatFigure(to, style)}</span>
    </b>
  )
}

function formatFigure(n, { decimals, prefix, suffix }) {
  const number = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
  return prefix + number.format(n) + suffix
}

// Opens a ready-made account with six cases, so a visitor sees the ladder without typing anything.
function SampleAccount({ onSignIn }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function open() {
    setBusy(true)
    setError('')
    try {
      const res = await api('/auth/sample', { method: 'POST' })
      onSignIn(res.user)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return (
    <>
      <button className="button secondary" onClick={open} disabled={busy}>
        {busy ? 'Opening…' : 'Try a sample account'}
      </button>
      {error && (
        <p className="sample-error" role="alert">
          {error}
        </p>
      )}
    </>
  )
}

export function Landing({ onSignIn }) {
  return (
    <main className="landing">
      <HeroBackdrop labelledBy="hero-title">
        <div className="hero shell">
          <TicketDeck cards={sampleCards} />
          <div className="hero-side">
            <h1 id="hero-title">
              Every complaint has a ladder. Know your next rung, and its last day.
            </h1>
            <p>
              Log the tickets, replies and promises from a complaint against a bank, insurer, shop
              or airline. Redress works out when you can go over the company’s head, to whom, and by
              when, with the rule it comes from.
            </p>
            <div className="hero-actions">
              <a href="#/register" className="button">
                Open a case file
              </a>
              <SampleAccount onSignIn={onSignIn} />
              <a href="#/example">Watch a case climb</a>
            </div>
          </div>
        </div>
      </HeroBackdrop>
      <section className="problem" aria-labelledby="problem-title">
        <div className="shell">
          <h2 id="problem-title">The routes work. Their rules are easy to miss.</h2>
          <ul className="figures">
            {figures.map((f) => (
              <li key={f.source}>
                <p>{f.text}</p>
                <a href={f.href} target="_blank" rel="noreferrer">
                  {f.source} <ArrowUpRightIcon aria-hidden="true" size={12} />
                </a>
              </li>
            ))}
          </ul>
          <p className="problem-close">
            Each route has its own entry conditions and deadlines. The RBI scheme has separate
            response and filing periods, an online seller’s grievance officer has a month, and a
            consumer commission case has a two-year limit. People lose ticket numbers, miss windows,
            or give up after the third chatbot.
          </p>
        </div>
      </section>
      <ExampleCase />
      <section className="closing shell">
        <h2>Start with the ticket number you already have.</h2>
        <p>
          Redress is a private record, not a filing service or legal advice. You file with the
          authority yourself; it tells you when and where.
        </p>
        <a href="#/register" className="button">
          Open a case file
        </a>
      </section>
    </main>
  )
}
