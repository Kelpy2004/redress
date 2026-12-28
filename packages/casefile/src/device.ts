import { z } from 'zod'
import { hpke } from './lock.ts'
import { hashOf, Refused, utf8 } from './signed.ts'

const publicKey = z.base64().length(44)
export const card = z.strictObject({ signing: publicKey, sealing: publicKey })
export type Card = z.infer<typeof card>

export interface Device {
  id: string
  card: Card
  signing: CryptoKey
  sealing: CryptoKeyPair
}

// the id comes from the keys, so comparing ids on two screens is enough to know the keys are real
export const idOf = async ({ signing, sealing }: Card) =>
  (await hashOf(JSON.stringify([signing, sealing]))).slice(0, 32)

const rawKey = async (key: CryptoKey) =>
  new Uint8Array(await crypto.subtle.exportKey('raw', key)).toBase64()

export async function newDevice(): Promise<Device> {
  const signing = (await crypto.subtle.generateKey('Ed25519', false, [
    'sign',
    'verify',
  ])) as CryptoKeyPair
  const sealing = (await crypto.subtle.generateKey('X25519', false, [
    'deriveBits',
  ])) as CryptoKeyPair
  const card = {
    signing: await rawKey(signing.publicKey),
    sealing: await rawKey(sealing.publicKey),
  }
  return { id: await idOf(card), card, signing: signing.privateKey, sealing }
}

// no I, L, O or U, because people read them as other characters
const letters = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const secretLength = 17
const checkLength = 3

const checkOf = async (secret: Uint8Array<ArrayBuffer>) =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', secret)).slice(0, checkLength)

export async function newRecoveryCode(): Promise<string> {
  const secret = crypto.getRandomValues(new Uint8Array(secretLength))
  let number = BigInt(`0x${secret.toHex()}${(await checkOf(secret)).toHex()}`)
  let code = ''
  for (let i = 0; i < 32; i++, number >>= 5n) code = letters[Number(number & 31n)] + code
  return code.match(/.{4}/g)!.join('-')
}

async function secretIn(code: string): Promise<Uint8Array<ArrayBuffer>> {
  const typed = code.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')
  let number = 0n
  for (const letter of typed) number = number * 32n + BigInt(letters.indexOf(letter))
  if (typed.length === 32 && number >= 0n) {
    const bytes = Uint8Array.fromHex(number.toString(16).padStart(40, '0'))
    const secret = bytes.slice(0, secretLength)
    if ((await checkOf(secret)).toHex() === bytes.slice(secretLength).toHex()) return secret
  }
  throw new Refused('This recovery code has a typing mistake in it.')
}

// what every Ed25519 private key starts with in the PKCS #8 format, the only one Web Crypto imports
const pkcs8 = Uint8Array.fromHex('302e020100300506032b657004220420')

export async function deviceFromCode(code: string): Promise<Device> {
  const secret = await crypto.subtle.importKey('raw', await secretIn(code), 'HKDF', false, [
    'deriveBits',
  ])
  const derive = async (use: string) => {
    const settings = {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: utf8('redress recovery'),
      info: utf8(use),
    }
    return new Uint8Array(await crypto.subtle.deriveBits(settings, secret, 256))
  }
  const seed = new Uint8Array([...pkcs8, ...(await derive('signing'))])
  const extractable = await crypto.subtle.importKey('pkcs8', seed, 'Ed25519', true, ['sign'])
  const { x } = await crypto.subtle.exportKey('jwk', extractable)
  const sealing = await hpke.kem.deriveKeyPair(await derive('sealing'))
  const card = {
    signing: Uint8Array.fromBase64(x!, { alphabet: 'base64url' }).toBase64(),
    sealing: await rawKey(sealing.publicKey),
  }
  return { id: await idOf(card), card, signing: extractable, sealing }
}
