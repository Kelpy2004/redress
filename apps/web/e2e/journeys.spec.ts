import {
  addCase,
  addNote,
  agree,
  checkNow,
  deviceId,
  expect,
  linkTo,
  saveCode,
  start,
  status,
  test,
} from './setup.ts'

test('from the question on the home page to a case that is still there after a reload', async ({
  newDevice,
}) => {
  const page = await newDevice()
  await page.goto('/')
  await page.getByLabel('Kind of company').selectOption('energy')
  await page.getByLabel('Day you complained').fill('2020-01-02')
  await expect(page.getByText('You can go to the Energy Ombudsman now.')).toBeVisible()
  await page.getByRole('link', { name: 'Keep this case' }).click()
  await page.getByRole('button', { name: 'Start on this device' }).click()
  await saveCode(page)
  await expect(page.getByLabel('What it does')).toHaveValue('energy')
  await expect(page.getByLabel('Day you complained to it')).toHaveValue('2020-01-02')
  await page.getByLabel('What went wrong').fill('Billed for an empty flat')
  await page.getByLabel('Company', { exact: true }).fill('Northwind Energy')
  await page.getByRole('button', { name: 'Add case' }).click()
  await expect(status(page)).toHaveText('Saved.')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Billed for an empty flat' })).toBeVisible()
})

test('two linked devices write while one is offline, and both end up with everything', async ({
  newDevice,
}) => {
  const phone = await newDevice()
  await start(phone)
  await addCase(phone, 'Charged for a line I cancelled')
  const laptop = await newDevice()
  await laptop.goto('/cases/')
  await laptop.getByRole('button', { name: 'Link to my other device' }).click()
  await linkTo(phone, await deviceId(laptop), 'Laptop')

  await laptop.getByRole('link', { name: 'Charged for a line I cancelled' }).click()
  await laptop.context().setOffline(true)
  await addNote(laptop, 'Written on the train')
  await expect(status(laptop)).toContainText('1 change is saved here and will be sent later')
  await phone.getByRole('link', { name: 'Cases', exact: true }).click()
  await phone.getByRole('link', { name: 'Charged for a line I cancelled' }).click()
  await addNote(phone, 'Written at home')
  await expect(status(phone)).toHaveText('Saved.')

  await laptop.context().setOffline(false)
  await expect(status(laptop)).toHaveText('Saved.')
  await checkNow(phone)
  for (const page of [phone, laptop]) {
    await expect(page.getByText('Written on the train')).toBeVisible()
    await expect(page.getByText('Written at home')).toBeVisible()
  }
  await expect(phone.getByText('Added by Laptop')).toBeVisible()
})

test('a removed device is asked about first, and then loses every case', async ({ newDevice }) => {
  const phone = await newDevice()
  await start(phone)
  await addCase(phone, 'Charged for a line I cancelled')
  const laptop = await newDevice()
  await laptop.goto('/cases/')
  await laptop.getByRole('button', { name: 'Link to my other device' }).click()
  await linkTo(phone, await deviceId(laptop), 'Laptop')
  await expect(laptop.getByRole('link', { name: 'Charged for a line I cancelled' })).toBeVisible()

  await agree(phone, 'Remove from all cases')
  await expect(phone.getByRole('heading', { name: 'Linked devices' })).toBeHidden()
  await checkNow(laptop)
  await expect(laptop.getByText('You no longer have access')).toBeVisible()
  await expect(laptop.getByText('it was removed from yours')).toBeVisible()
})

test('a device that is waiting to be linked still waits after a reload', async ({ newDevice }) => {
  const laptop = await newDevice()
  await laptop.goto('/cases/')
  await laptop.getByRole('button', { name: 'Link to my other device' }).click()
  const id = await deviceId(laptop)
  await laptop.reload()
  expect(await deviceId(laptop)).toBe(id)
  await laptop.getByRole('button', { name: 'Go back' }).click()
  await expect(laptop.getByRole('button', { name: 'Start on this device' })).toBeVisible()
})

test('erasing a shared computer leaves nothing to open', async ({ newDevice }) => {
  const page = await newDevice()
  await start(page)
  await addCase(page, 'Charged for a line I cancelled')
  await page.getByRole('link', { name: 'Devices' }).click()
  await agree(page, 'Erase this device')
  await expect(page.getByRole('button', { name: 'Start on this device' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Start on this device' })).toBeVisible()
})

test('opens and takes a new case with no connection at all', async ({ newDevice }) => {
  const page = await newDevice()
  await start(page)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.context().setOffline(true)
  await page.reload()
  await addCase(page, 'Bag lost in a tunnel')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Bag lost in a tunnel' })).toBeVisible()
  await expect(status(page)).toContainText('Offline')
  await page.goto('/guides/india/banking/')
  await expect(page.getByRole('heading', { name: 'Banking complaints in India' })).toBeVisible()

  await page.goto('/cases/')
  await page.context().setOffline(false)
  await expect(status(page)).toHaveText('Saved.')
})

test('a recovery code brings the cases back and locks out the lost phone', async ({
  newDevice,
}) => {
  const phone = await newDevice()
  const code = await start(phone)
  await addCase(phone, 'Charged for a line I cancelled')
  await expect(status(phone)).toHaveText('Saved.')

  const tablet = await newDevice()
  await tablet.goto('/cases/')
  await tablet.getByRole('button', { name: 'Use a recovery code' }).click()
  // typed the way people type, in lower case and with spaces
  await tablet.getByLabel('Recovery code').fill(code.toLowerCase().replaceAll('-', ' '))
  await tablet.getByRole('button', { name: 'Continue' }).click()
  expect(await saveCode(tablet)).not.toBe(code)
  await tablet.getByRole('link', { name: 'Charged for a line I cancelled' }).click()
  await expect(tablet.getByRole('button', { name: 'Add a contact' })).toBeVisible()

  await checkNow(phone)
  await expect(phone.getByText('You no longer have access to this case')).toBeVisible()
  await expect(phone.getByRole('button', { name: 'Add a contact' })).toBeHidden()
})

test('a helper sees one case, adds to it, and can be removed', async ({ newDevice }) => {
  const mine = await newDevice()
  await start(mine)
  await addCase(mine, 'Private matter')
  await mine.getByRole('link', { name: 'Cases', exact: true }).click()
  await addCase(mine, 'Charged for a line I cancelled')
  const aunt = await newDevice()
  await start(aunt)
  await aunt.getByRole('link', { name: 'Devices' }).click()
  await expect(status(aunt)).toHaveText('Saved.')
  const id = await deviceId(aunt)

  await mine.getByText('Share this case').click()
  const form = mine.getByRole('form', { name: 'Share with someone' })
  await form.getByLabel('The id on its screen').fill(id)
  await form.getByLabel('Their name').fill('Aunt Mary')
  await form.getByRole('button', { name: 'Share with someone' }).click()
  await expect(mine.getByRole('listitem').filter({ hasText: 'Aunt Mary' })).toBeVisible()

  await checkNow(aunt)
  await aunt.getByRole('link', { name: 'Cases', exact: true }).click()
  await expect(aunt.getByText('Shared with you')).toHaveCount(1)
  await expect(aunt.getByText('Private matter')).toHaveCount(0)
  await aunt.getByRole('link', { name: 'Charged for a line I cancelled' }).click()
  await addNote(aunt, 'I was in the room when they promised this')
  await expect(status(aunt)).toHaveText('Saved.')
  await checkNow(mine)
  await expect(mine.getByText('Added by Aunt Mary')).toBeVisible()

  await agree(mine, 'Stop sharing')
  await expect(mine.getByRole('button', { name: 'Stop sharing' })).toBeHidden()
  await checkNow(aunt)
  await expect(aunt.getByText('You no longer have access to this case')).toBeVisible()
})

test('only one tab writes, and the next one takes over when it closes', async ({ newDevice }) => {
  const first = await newDevice()
  await start(first)
  await addCase(first, 'Charged for a line I cancelled')
  const second = await first.context().newPage()
  await second.goto('/cases/')
  await expect(second.getByText('Your cases are open in another tab')).toBeVisible()
  await first.close()
  await expect(second.getByRole('link', { name: /Charged for a line/ })).toBeVisible()
})
