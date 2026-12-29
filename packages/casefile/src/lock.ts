import { Aes256Gcm, CipherSuite, DhkemX25519HkdfSha256, HkdfSha256 } from '@hpke/core'
import { z } from 'zod'
import { utf8 } from './signed.ts'

export const hpke = new CipherSuite({
  kem: new DhkemX25519HkdfSha256(),
  kdf: new HkdfSha256(),
  aead: new Aes256Gcm(),
})

// `about` says what the bytes are for. opening them for anything else fails

export const lockedFor = z.strictObject({ enc: z.base64(), sealed: z.base64() })

export async function lockFor(publicKey: string, about: string, secret: Uint8Array<ArrayBuffer>) {
  const recipientPublicKey = await hpke.kem.deserializePublicKey(Uint8Array.fromBase64(publicKey))
  const { enc, ct } = await hpke.seal({ recipientPublicKey, info: utf8(about) }, secret)
  return { enc: new Uint8Array(enc).toBase64(), sealed: new Uint8Array(ct).toBase64() }
}

export async function unlock(
  recipientKey: CryptoKeyPair,
  about: string,
  { enc, sealed }: z.infer<typeof lockedFor>,
) {
  const sender = { recipientKey, enc: Uint8Array.fromBase64(enc), info: utf8(about) }
  return new Uint8Array(await hpke.open(sender, Uint8Array.fromBase64(sealed)))
}

export const encrypted = z.strictObject({ nonce: z.base64(), sealed: z.base64() })
type Encrypted = z.infer<typeof encrypted>

const aes = (key: Uint8Array<ArrayBuffer>, use: KeyUsage) =>
  crypto.subtle.importKey('raw', key, 'AES-GCM', false, [use])

export async function encrypt(
  key: Uint8Array<ArrayBuffer>,
  about: string,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<Encrypted> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const settings = { name: 'AES-GCM', iv, additionalData: utf8(about) }
  const sealed = await crypto.subtle.encrypt(settings, await aes(key, 'encrypt'), bytes)
  return { nonce: iv.toBase64(), sealed: new Uint8Array(sealed).toBase64() }
}

export async function decrypt(
  key: Uint8Array<ArrayBuffer>,
  about: string,
  { nonce, sealed }: Encrypted,
) {
  const iv = Uint8Array.fromBase64(nonce)
  const settings = { name: 'AES-GCM', iv, additionalData: utf8(about) }
  const bytes = Uint8Array.fromBase64(sealed)
  return new Uint8Array(await crypto.subtle.decrypt(settings, await aes(key, 'decrypt'), bytes))
}
