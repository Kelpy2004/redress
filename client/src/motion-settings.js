import { useEffect } from 'react'
import Lenis from 'lenis'
import { useReducedMotion } from 'motion/react'

export const ease = [0.16, 1, 0.3, 1]

export function useSmoothScroll() {
  const reduced = useReducedMotion()
  useEffect(() => {
    if (reduced) return
    const lenis = new Lenis({ lerp: 0.12, anchors: true })
    let frame = requestAnimationFrame(function step(time) {
      lenis.raf(time)
      frame = requestAnimationFrame(step)
    })
    return () => {
      cancelAnimationFrame(frame)
      lenis.destroy()
    }
  }, [reduced])
}

export const rowMotion = (i) => ({
  initial: { opacity: 0, y: 24 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.3 },
  transition: { duration: 0.7, delay: Math.min(i, 8) * 0.06, ease },
})

export const dealt = {
  initial: { scale: 0.28, rotate: -14, y: 60, opacity: 0 },
  animate: { scale: 1, rotate: -2, y: 0, opacity: 1 },
  transition: { type: 'spring', stiffness: 90, damping: 16, delay: 0.1 },
}

export function openTicket(event, color, card = event.currentTarget) {
  // reduced motion: just follow the href
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  event.preventDefault()
  const box = card.getBoundingClientRect()
  const href = event.currentTarget.getAttribute('href')
  window.dispatchEvent(new CustomEvent('ticket-open', { detail: { box, color, href } }))
}
