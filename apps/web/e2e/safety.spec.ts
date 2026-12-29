import AxeBuilder from '@axe-core/playwright'
import { addCase, addNote, expect, start, status, test } from './setup.ts'

test('the database never holds a word anyone wrote', async ({ api, newDevice }) => {
  const page = await newDevice()
  await start(page)
  await addCase(page, 'Charged for a line I cancelled')
  await addNote(page, 'They hung up on me')
  await expect(status(page)).toHaveText('Saved.')
  const tables = await api.query(
    `select table_name as name from information_schema.tables where table_schema = 'public'`,
  )
  const stored = await Promise.all(tables.map(({ name }) => api.query(`select * from ${name}`)))
  const text = JSON.stringify(stored)
  // so an empty database can't pass
  expect(text.length).toBeGreaterThan(1000)
  for (const word of ['Charged', 'Northline', 'hung up', 'telecom', '2026-12-01']) {
    expect(text).not.toContain(word)
  }
})

test('a script that got into the page can neither run nor send anything away', async ({
  newDevice,
}) => {
  const page = await newDevice()
  await page.goto('/cases/')
  const ran = await page.evaluate(() => {
    const script = document.createElement('script')
    script.textContent = 'window.stolen = true'
    document.body.append(script)
    return 'stolen' in window
  })
  expect(ran).toBe(false)
  const sent = await page.evaluate(() => {
    const { promise, resolve } = Promise.withResolvers<string>()
    document.addEventListener('securitypolicyviolation', ({ blockedURI }) => {
      if (blockedURI.startsWith('https:')) resolve(blockedURI)
    })
    void fetch('https://example.com/', { mode: 'no-cors' }).catch(() => {})
    return promise
  })
  expect(sent).toBe('https://example.com/')
})

test('the keys cannot be read out of the browser', async ({ newDevice }) => {
  const page = await newDevice()
  await start(page)
  await expect(status(page)).toBeVisible()
  const extractable = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const opening = indexedDB.open('redress')
      opening.onsuccess = () => resolve(opening.result)
    })
    const kept = await new Promise<unknown>((resolve) => {
      const asking = db.transaction('kept').objectStore('kept').get('me')
      asking.onsuccess = () => resolve(asking.result)
    })
    const found: boolean[] = []
    const look = (value: unknown) => {
      if (value instanceof CryptoKey) {
        if (value.type !== 'public') found.push(value.extractable)
      } else if (value && typeof value === 'object') Object.values(value).forEach(look)
    }
    look(kept)
    return found
  })
  // one to sign with, one to open case keys with
  expect(extractable).toEqual([false, false])
})

test('nothing is cut off on a small phone', async ({ newDevice }) => {
  const page = await newDevice()
  await page.setViewportSize({ width: 320, height: 640 })
  const check = async (place: string) => {
    const widest = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(widest, place).toBe(320)
  }
  for (const address of ['/', '/guides/', '/guides/united-kingdom/energy/']) {
    await page.goto(address)
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await check(address)
  }
  await start(page)
  await addCase(page, 'Charged for a line I cancelled')
  await addNote(page, `https://northline.example/chat/${'0123456789'.repeat(6)}`)
  await check('case')
  await page.getByRole('link', { name: 'Devices' }).click()
  await check('devices')
})

test('every kind of page passes the accessibility checks', async ({ newDevice }) => {
  const page = await newDevice()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const check = async (place: string) => {
    const { violations } = await new AxeBuilder({ page }).analyze()
    const problems = violations.flatMap(({ id, nodes }) =>
      nodes.map(({ html }) => `${id}: ${html}`),
    )
    expect(problems, place).toEqual([])
  }
  for (const address of ['/', '/guides/', '/guides/united-kingdom/energy/']) {
    await page.goto(address)
    await check(address)
  }
  await start(page)
  await page.getByRole('link', { name: 'Add a case' }).click()
  await check('new case')
  await page.getByRole('link', { name: 'Cases', exact: true }).click()
  await addCase(page, 'Charged for a line I cancelled')
  await page.getByRole('button', { name: 'Add a contact' }).click()
  await page.getByText('Share this case').click()
  await check('case')
  await page.getByRole('link', { name: 'Devices' }).click()
  await check('devices')
  await page.getByRole('link', { name: 'Cases', exact: true }).click()
  await check('list')
})
