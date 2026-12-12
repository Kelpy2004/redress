import { Fragment, useRef, useState } from 'react'
import { AnimatePresence, motion, useMotionValue, useScroll, useTransform } from 'motion/react'
import { TicketCard } from './ticket-card.jsx'
import { dealt, openTicket } from './motion-settings.js'

const away = { x: -1100, y: -800, rotate: -38 }

// The top ticket of the deck. Dragging bends it toward the hand; let go far or fast enough and
// it is thrown in that direction.
function Throwable({ ticket, onThrow }) {
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const rotateY = useTransform(x, [-300, 300], [26, -26])
  const rotateX = useTransform(y, [-300, 300], [-20, 20])
  return (
    <TicketCard
      {...ticket}
      style={{ x, y, rotateX, rotateY }}
      drag
      dragSnapToOrigin
      dragElastic={0.9}
      whileDrag={{ scale: 1.04, cursor: 'grabbing' }}
      onDragEnd={(e, { offset, velocity }) => {
        const far = Math.hypot(offset.x, offset.y) > 140
        const speed = Math.hypot(velocity.x, velocity.y)
        if (!far && speed < 700) return
        const length = speed || 1
        onThrow({
          x: (velocity.x / length) * 1400,
          y: (velocity.y / length) * 1000,
          rotate: velocity.x < 0 ? -38 : 38,
        })
      }}
      {...dealt}
      exit={(to) => ({
        ...to,
        scale: 0.55,
        opacity: 0,
        transition: { duration: 0.7, ease: [0.5, 0, 0.75, 0] },
      })}
    />
  )
}

// The card's headline, letters arriving out of order like a sign being put up. Letters stay
// grouped by word so a line never breaks inside one.
function Caption({ text }) {
  const count = text.length
  let at = 0
  return (
    <p className="deck-caption" aria-hidden="true">
      {text.split(' ').map((word, w) => (
        <Fragment key={w}>
          {w > 0 && ' '}
          <span className="caption-word">
            {[...word].map((letter) => {
              const i = at++
              return (
                <motion.span
                  key={i}
                  initial={{ opacity: 0, y: '35%' }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.35 + ((i * 7) % count) * 0.03 }}
                >
                  {letter}
                </motion.span>
              )
            })}
          </span>
        </Fragment>
      ))}
    </p>
  )
}
// A deck of tickets dealt onto the page. Each card has a ticket, a caption and a wash colour
// the band behind it fades to; cards with an href can be opened.
export function TicketDeck({ cards }) {
  const stage = useRef(null)
  const top = useRef(null)
  const [turn, setTurn] = useState(0)
  const [throwTo, setThrowTo] = useState(away)
  const card = cards[turn % cards.length]
  // Scrolling down carries the deck off toward the top left, as if swept off the desk.
  const { scrollYProgress } = useScroll({ target: stage, offset: ['start start', 'end start'] })
  const sweepX = useTransform(scrollYProgress, [0, 1], ['0vw', '-55vw'])
  const sweepY = useTransform(scrollYProgress, [0, 1], ['0vh', '-45vh'])
  const sweepRotate = useTransform(scrollYProgress, [0, 1], [0, -24])
  const next = (to = away) => {
    setThrowTo(to)
    setTurn(turn + 1)
  }
  return (
    <div className="deck" ref={stage}>
      <motion.div
        className="deck-tint"
        aria-hidden="true"
        animate={{ backgroundColor: card.wash }}
        transition={{ duration: 0.8 }}
      />
      <motion.div className="deck-stage" style={{ x: sweepX, y: sweepY, rotate: sweepRotate }}>
        {cards.length > 1 && <div className="deck-back one" aria-hidden="true" />}
        {cards.length > 2 && <div className="deck-back two" aria-hidden="true" />}
        <div className="deck-top" ref={top} aria-live="polite">
          <AnimatePresence custom={throwTo}>
            <Throwable key={turn} ticket={card.ticket} onThrow={next} />
          </AnimatePresence>
        </div>
      </motion.div>
      <div className="deck-foot">
        <Caption key={turn} text={card.caption} />
        <div className="deck-controls">
          {card.href && (
            <a
              className="button"
              href={card.href}
              onClick={(e) => openTicket(e, card.wash, top.current)}
            >
              Open this case
            </a>
          )}
          {cards.length > 1 && (
            <>
              <button type="button" onClick={() => next()}>
                Next ticket
              </button>
              <span>
                {(turn % cards.length) + 1} / {cards.length}
              </span>
              <span className="deck-hint">or drag the ticket and throw it</span>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
