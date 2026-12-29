import type { Shelf } from './desk.ts'

const answerTo = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

export async function openShelf(): Promise<Shelf> {
  const opening = indexedDB.open('redress', 1)
  opening.onupgradeneeded = () => opening.result.createObjectStore('kept')
  const db = await answerTo(opening)
  const change = (work: (kept: IDBObjectStore) => void) =>
    new Promise<void>((resolve, reject) => {
      // strict, so "saved" means it's on the disk and not in a buffer
      const transaction = db.transaction('kept', 'readwrite', { durability: 'strict' })
      work(transaction.objectStore('kept'))
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(transaction.error)
    })
  return {
    async all() {
      const kept = db.transaction('kept').objectStore('kept')
      const [keys, values] = await Promise.all([
        answerTo(kept.getAllKeys()),
        answerTo(kept.getAll() as IDBRequest<unknown[]>),
      ])
      return keys.map((key, i) => [String(key), values[i]])
    },
    put: (key, value) => change((kept) => kept.put(value, key)),
    clear: () => change((kept) => kept.clear()),
  }
}
