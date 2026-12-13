import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(cleanup)

// jsdom has no IntersectionObserver, treat everything as in view
globalThis.IntersectionObserver = class {
  constructor(callback) {
    this.callback = callback
  }
  observe() {
    this.callback([{ isIntersecting: true }])
  }
  unobserve() {}
  disconnect() {}
}

// or ResizeObserver, which the smooth scroll needs
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
