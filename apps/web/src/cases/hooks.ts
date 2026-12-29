import { useEffect, useState, useSyncExternalStore } from 'react'
import { Desk, type Shelf } from '../desk.ts'
import { openShelf } from '../shelf.ts'

const onHash = (listener: () => void) => {
  addEventListener('hashchange', listener)
  return () => removeEventListener('hashchange', listener)
}

// The address after the # never leaves the browser, so the server's logs don't show which case is open.
export function usePlace() {
  const hash = useSyncExternalStore(onHash, () => location.hash.slice(1))
  const [name, query] = hash.split('?')
  return { name, query: new URLSearchParams(query) }
}
export const goTo = (place: string) => void (location.hash = place)

async function canEncrypt() {
  try {
    Uint8Array.fromBase64('')
    await crypto.subtle.generateKey('Ed25519', false, ['sign', 'verify'])
    await crypto.subtle.generateKey('X25519', false, ['deriveBits'])
    return true
  } catch {
    return false
  }
}

export type Opening =
  | { state: 'opening' }
  | { state: 'elsewhere' }
  | { state: 'unsupported' }
  | { state: 'open'; shelf: Shelf; desk: Desk | null }

// Two tabs would overwrite each other's saved file, so only the tab that holds the lock opens it.
export function useOpening() {
  const [opening, setOpening] = useState<Opening>({ state: 'opening' })
  useEffect(() => {
    const { promise: closed, resolve: close } = Promise.withResolvers<void>()
    const waiting = new AbortController()
    const patience = setTimeout(() => setOpening({ state: 'elsewhere' }), 500)
    async function open() {
      if (!(await canEncrypt())) return setOpening({ state: 'unsupported' })
      await navigator.locks.request('redress', { signal: waiting.signal }, async () => {
        clearTimeout(patience)
        const shelf = await openShelf()
        setOpening({ state: 'open', shelf, desk: await Desk.open(shelf, location.origin) })
        await closed
      })
    }
    open()
      .catch((err: Error) => {
        if (err.name !== 'AbortError') throw err
      })
      .finally(() => clearTimeout(patience))
    return () => {
      waiting.abort()
      close()
    }
  }, [])
  return opening
}

const syncEvery = 20_000

export function useDesk(desk: Desk) {
  useSyncExternalStore(desk.subscribe, () => desk.version)
  // only here, since a visitor who reads one guide shouldn't download the whole app
  useEffect(() => void navigator.serviceWorker?.register('/sw.js'), [])
  useEffect(() => {
    const sync = () => {
      if (document.visibilityState === 'visible') void desk.sync()
    }
    sync()
    const timer = setInterval(sync, syncEvery)
    addEventListener('online', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      clearInterval(timer)
      removeEventListener('online', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [desk])
}

// runs one thing at a time and keeps the reason when it fails
export function useAttempt() {
  const [isBusy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  async function attempt(work: () => Promise<void>) {
    setBusy(true)
    setProblem(null)
    try {
      await work()
    } catch (err) {
      const isOffline = err instanceof TypeError
      setProblem(isOffline ? "You're offline. This needs a connection." : (err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return { isBusy, problem, attempt }
}
