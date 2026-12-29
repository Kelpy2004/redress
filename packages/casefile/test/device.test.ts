import { expect, it } from 'vitest'
import { deviceFromCode, idOf, newDevice, newRecoveryCode } from '../src/device.ts'
import { sign, verify } from '../src/signed.ts'

it('keeps private keys where no script can copy them', async () => {
  const { signing, sealing } = await newDevice()
  await expect(crypto.subtle.exportKey('pkcs8', signing)).rejects.toThrow('not extractable')
  await expect(crypto.subtle.exportKey('pkcs8', sealing.privateKey)).rejects.toThrow(
    'not extractable',
  )
})

it('names a device after its public keys, so a swapped key changes the name', async () => {
  const [mine, other] = [await newDevice(), await newDevice()]
  expect(mine.id).toMatch(/^[0-9a-f]{32}$/)
  expect(await idOf({ ...mine.card, sealing: other.card.sealing })).not.toBe(mine.id)
})

it('gives the same keys for the same recovery code, however it is typed', async () => {
  const code = await newRecoveryCode()
  expect(code).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/)
  const device = await deviceFromCode(code)
  const typed = code.toLowerCase().replaceAll('-', ' ').replaceAll('0', 'o').replaceAll('1', 'l')
  const again = await deviceFromCode(typed)
  expect(again.id).toBe(device.id)
  expect(await verify(await sign({ hello: 1 }, again.signing), device.card.signing)).toBe(true)
})

it('notices a typing mistake in a recovery code', async () => {
  const code = await newRecoveryCode()
  const wrong = (code[0] === '7' ? '8' : '7') + code.slice(1)
  await expect(deviceFromCode(wrong)).rejects.toThrow('typing mistake')
  await expect(deviceFromCode(code.slice(0, -1))).rejects.toThrow('typing mistake')
})

it('does not accept a changed text or another signer', async () => {
  const [mine, other] = [await newDevice(), await newDevice()]
  const signed = await sign({ amount: 1 }, mine.signing)
  expect(await verify(signed, mine.card.signing)).toBe(true)
  expect(await verify(signed, other.card.signing)).toBe(false)
  expect(await verify({ ...signed, text: '{"amount":2}' }, mine.card.signing)).toBe(false)
})
