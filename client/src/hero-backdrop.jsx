import { useRef, useState } from 'react'
import {
  motion,
  useInView,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'motion/react'

const cell = 64

// Staircases drawn on the 64px time grid, in grid cells. Each is a case climbing its ladder:
// along the axis while it waits, then up a rung.
const climbs = [
  {
    tone: 'signal',
    cells: [
      [0, 7],
      [3, 7],
      [3, 5],
      [9, 5],
      [9, 3],
      [15, 3],
      [15, 1],
      [26, 1],
    ],
  },
  {
    tone: 'due',
    cells: [
      [6, 8],
      [11, 8],
      [11, 6],
      [16, 6],
      [16, 4],
      [20, 4],
      [20, 2],
      [26, 2],
    ],
  },
  {
    tone: 'stamp',
    cells: [
      [14, 8],
      [18, 8],
      [18, 7],
      [22, 7],
      [22, 3],
      [26, 3],
    ],
  },
]
const toPath = (cells) => 'M' + cells.map(([x, y]) => `${x * cell} ${y * cell}`).join(' L')

export function HeroBackdrop({ children, labelledBy }) {
  const band = useRef(null)
  const inView = useInView(band)
  const reduced = useReducedMotion()
  const [paused, setPaused] = useState(false)
  // The spotlight trails the pointer on a spring, so it eases after the hand instead of snapping.
  const x = useSpring(useMotionValue(900), { stiffness: 120, damping: 22 })
  const y = useSpring(useMotionValue(220), { stiffness: 120, damping: 22 })
  const spotlight = useMotionTemplate`radial-gradient(320px circle at ${x}px ${y}px, #000 20%, transparent)`
  return (
    <section
      ref={band}
      className={'hero-band' + (paused || !inView ? ' paused' : '')}
      onPointerMove={(e) => {
        const box = band.current.getBoundingClientRect()
        x.set(e.clientX - box.left)
        y.set(e.clientY - box.top)
      }}
      aria-labelledby={labelledBy}
    >
      <div className="backdrop" aria-hidden="true">
        <motion.div
          className="grid-lit"
          style={{ maskImage: spotlight, WebkitMaskImage: spotlight }}
        />
        <svg className="climbs" width={26 * cell} height={16 * cell}>
          {climbs.map((climb, i) => (
            <g key={climb.tone} className={climb.tone}>
              <motion.path
                className="track"
                d={toPath(climb.cells)}
                initial={reduced ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 1.8, delay: 0.2 + i * 0.25, ease: [0.16, 1, 0.3, 1] }}
              />
              {climb.cells.slice(1, -1).map(([cx, cy], j) => (
                <motion.rect
                  key={cx + '-' + cy}
                  className="node"
                  x={cx * cell - 4}
                  y={cy * cell - 4}
                  width="8"
                  height="8"
                  initial={reduced ? false : { scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ delay: 0.5 + i * 0.25 + j * 0.2, type: 'spring', bounce: 0.5 }}
                />
              ))}
              <path
                className="beam"
                d={toPath(climb.cells)}
                pathLength="1"
                style={{ animationDelay: 1.6 + i * 1.9 + 's' }}
              />
            </g>
          ))}
        </svg>
      </div>
      {children}
      <button
        type="button"
        className="motion-toggle"
        aria-pressed={paused}
        onClick={() => setPaused(!paused)}
      >
        {paused ? 'Play background' : 'Pause background'}
      </button>
    </section>
  )
}
