import { useRef } from 'react'
import { motion, useMotionTemplate, useMotionValue, useSpring } from 'motion/react'

export function HeroBackdrop({ children, labelledBy }) {
  const band = useRef(null)
  // The spotlight trails the pointer on a spring, so it eases after the hand instead of snapping.
  const x = useSpring(useMotionValue(900), { stiffness: 120, damping: 22 })
  const y = useSpring(useMotionValue(220), { stiffness: 120, damping: 22 })
  const spotlight = useMotionTemplate`radial-gradient(320px circle at ${x}px ${y}px, #000 20%, transparent)`
  return (
    <section
      ref={band}
      className="hero-band"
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
      </div>
      {children}
    </section>
  )
}
