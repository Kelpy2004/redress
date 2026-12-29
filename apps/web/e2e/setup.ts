import { type BrowserContext, expect, type Page, test as base } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { startApi } from '../../api/test/start.ts'

interface Fixtures {
  api: Awaited<ReturnType<typeof startApi>>
  newDevice: () => Promise<Page>
}

export const test = base.extend<Fixtures>({
  // oxlint-disable-next-line no-empty-pattern
  api: async ({}, use) => {
    const api = await startApi(fileURLToPath(new URL('../out', import.meta.url)))
    await use(api)
    await api.stop()
  },
  // each browser context has its own storage, like a separate device
  newDevice: async ({ browser, api }, use) => {
    const contexts: BrowserContext[] = []
    const problems: string[] = []
    await use(async () => {
      const context = await browser.newContext({ baseURL: api.origin })
      contexts.push(context)
      const page = await context.newPage()
      page.on('pageerror', (err) => problems.push(err.message))
      return page
    })
    for (const context of contexts) await context.close()
    expect(problems).toEqual([])
  },
})
export { expect }

export async function start(page: Page) {
  await page.goto('/cases/')
  await page.getByRole('button', { name: 'Start on this device' }).click()
  return saveCode(page)
}

export async function saveCode(page: Page) {
  await expect(page.getByTestId('recovery-code')).toBeVisible()
  const groups = await page.getByTestId('recovery-code').locator('span').allTextContents()
  await page.getByLabel('The last four characters').fill(groups.at(-1)!)
  await page.getByRole('button', { name: "I've saved it" }).click()
  return groups.join('-')
}

export async function addCase(page: Page, title: string) {
  await page.getByRole('link', { name: 'Add a case' }).click()
  await page.getByLabel('What went wrong').fill(title)
  await page.getByLabel('Company', { exact: true }).fill('Northline Broadband')
  await page.getByLabel('Day you complained to it').fill('2026-12-01')
  await page.getByRole('button', { name: 'Add case' }).click()
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
}

export async function addNote(page: Page, note: string) {
  await page.getByRole('button', { name: 'Add a contact' }).click()
  const form = page.getByRole('form', { name: 'Add a contact' })
  await form.getByLabel('What happened').selectOption('chase')
  await form.getByLabel('Notes').fill(note)
  await form.getByRole('button', { name: 'Save' }).click()
  await expect(form).toBeHidden()
  await expect(page.getByText(note)).toBeVisible()
}

export async function deviceId(page: Page) {
  await expect(page.getByTestId('device-id')).toBeVisible()
  return (await page.getByTestId('device-id').locator('span').allTextContents()).join(' ')
}

export async function linkTo(page: Page, id: string, name: string) {
  await page.getByRole('link', { name: 'Devices' }).click()
  const form = page.getByRole('form', { name: 'Link a device' })
  await form.getByLabel('The id on its screen').fill(id)
  await form.getByLabel('Its name').fill(name)
  await form.getByRole('button', { name: 'Link a device' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: name })).toBeVisible()
}

// for what can't be undone: the page has to ask, and this says yes
export async function agree(page: Page, button: string) {
  const asked = page.waitForEvent('dialog', { timeout: 5000 })
  await Promise.all([
    asked.then((dialog) => dialog.accept()),
    page.getByRole('button', { name: button }).click(),
  ])
}

export const status = (page: Page) => page.getByRole('status')

// the app checks by itself every 20 seconds, and at once when the connection is back
export const checkNow = (page: Page) => page.evaluate(() => dispatchEvent(new Event('online')))
