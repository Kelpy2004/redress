import { Fragment, useEffect, useRef, useState } from 'react'
import { animate, motion, useInView, useReducedMotion, useSpring } from 'motion/react'
import { ArrowRightIcon } from '@phosphor-icons/react'
import { ease } from './motion-settings.js'

// screen readers get the sentence once, not word by word
export function RiseText({ text, ...props }) {
  const reduced = useReducedMotion()
  return (
    <h1 {...props}>
      <span className="visually-hidden">{text}</span>
      <span className="rise" aria-hidden="true">
        {text.split(' ').map((word, i) => (
          <Fragment key={i}>
            {i > 0 && ' '}
            <span className="rise-word">
              <motion.span
                initial={reduced ? false : { y: '105%' }}
                animate={{ y: 0 }}
                transition={{ duration: 0.9, delay: 0.25 + i * 0.06, ease }}
              >
                {word}
              </motion.span>
            </span>
          </Fragment>
        ))}
      </span>
    </h1>
  )
}

const ink = 'var(--ink)'

export function Curtain({ page }) {
  const reduced = useReducedMotion()
  const opening = useRef(null)
  const [growing, setGrowing] = useState(null)
  const [color, setColor] = useState(ink)
  useEffect(() => {
    const open = (e) => {
      opening.current = e.detail
      setGrowing(e.detail)
    }
    const arrive = () => {
      setColor(opening.current ? opening.current.color : ink)
      opening.current = null
      setGrowing(null)
    }
    window.addEventListener('ticket-open', open)
    window.addEventListener('hashchange', arrive)
    return () => {
      window.removeEventListener('ticket-open', open)
      window.removeEventListener('hashchange', arrive)
    }
  }, [])
  if (reduced) return null
  return (
    <>
      {growing && (
        <motion.div
          className="ticket-opening"
          aria-hidden="true"
          style={{ backgroundColor: growing.color }}
          initial={{
            top: growing.box.top,
            left: growing.box.left,
            width: growing.box.width,
            height: growing.box.height,
            borderRadius: 14,
            rotate: -2,
          }}
          animate={{
            top: 0,
            left: 0,
            width: window.innerWidth,
            height: window.innerHeight,
            borderRadius: 0,
            rotate: 0,
          }}
          transition={{ duration: 0.65, ease: [0.76, 0, 0.24, 1] }}
          onAnimationComplete={() => {
            window.location.hash = growing.href
          }}
        />
      )}
      <motion.div
        key={page}
        className="curtain"
        aria-hidden="true"
        style={{ backgroundColor: color }}
        initial={{ scaleY: 1 }}
        animate={{ scaleY: 0 }}
        transition={{ duration: 0.75, ease: [0.76, 0, 0.24, 1] }}
      />
    </>
  )
}
export function Count({ value, format = String }) {
  const ref = useRef(null)
  const seen = useInView(ref, { once: true })
  const reduced = useReducedMotion()
  useEffect(() => {
    if (!seen || reduced) return
    // stop() on unmount fires one more update after the ref is null, so keep the node
    const node = ref.current
    const counting = animate(0, value, {
      duration: 1.4,
      ease,
      onUpdate: (n) => {
        node.textContent = format(Math.round(n))
      },
    })
    return () => counting.stop()
  }, [seen, reduced, value, format])
  return (
    <>
      <span ref={ref} aria-hidden="true">
        {format(reduced ? value : 0)}
      </span>
      <span className="visually-hidden">{format(value)}</span>
    </>
  )
}

export function Seal({ days, rim, tone }) {
  const late = days < 0
  return (
    <div className={'seal ' + (tone || '')} aria-hidden="true">
      <svg viewBox="0 0 200 200">
        <defs>
          <path id="seal-rim" d="M100 100m-78 0a78 78 0 1 1 156 0a78 78 0 1 1-156 0" />
        </defs>
        <circle cx="100" cy="100" r="96" />
        <text className="seal-rim">
          <textPath href="#seal-rim" textLength="488" lengthAdjust="spacing">
            {(rim + ' · ').repeat(rim.length < 26 ? 2 : 1)}
          </textPath>
        </text>
      </svg>
      <div className="seal-core">
        <strong>{Math.abs(days)}</strong>
        <span>{late ? 'days late' : days === 1 ? 'day left' : 'days left'}</span>
      </div>
    </div>
  )
}

export function BigLink({ href, above, lines, below }) {
  const x = useSpring(0, { stiffness: 300, damping: 30 })
  const y = useSpring(0, { stiffness: 300, damping: 30 })
  const [over, setOver] = useState(false)
  return (
    <a
      className="big-link"
      href={href}
      aria-label={lines.join(' ')}
      onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect()
        x.set(e.clientX - box.left)
        y.set(e.clientY - box.top)
      }}
      onPointerEnter={() => setOver(true)}
      onPointerLeave={() => setOver(false)}
    >
      <small>{above}</small>
      <span className="big-words">
        {lines.map((line) => (
          <span key={line}>{line}</span>
        ))}
      </span>
      <small>{below}</small>
      <motion.span
        className="big-cursor"
        aria-hidden="true"
        style={{ x, y }}
        animate={{ scale: over ? 1 : 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 22 }}
      >
        <ArrowRightIcon size={22} />
      </motion.span>
    </a>
  )
}
