import { z } from 'zod'

export const signed = z.strictObject({ text: z.string(), signature: z.base64() })
export type Signed = z.infer<typeof signed>

// something another device or the server sent that breaks the rules
export class Refused extends Error {}

export const utf8 = (text: string) => new TextEncoder().encode(text)

export async function hashOf(text: string): Promise<string> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', utf8(text))).toHex()
}

// the text is kept exactly as it was signed, so nobody has to agree on one way to write JSON
export async function sign(body: object, key: CryptoKey): Promise<Signed> {
  const text = JSON.stringify(body)
  const signature = await crypto.subtle.sign('Ed25519', key, utf8(text))
  return { text, signature: new Uint8Array(signature).toBase64() }
}

export async function verify({ text, signature }: Signed, publicKey: string): Promise<boolean> {
  const key = await crypto.subtle.importKey(
    'raw',
    Uint8Array.fromBase64(publicKey),
    'Ed25519',
    false,
    ['verify'],
  )
  return crypto.subtle.verify('Ed25519', key, Uint8Array.fromBase64(signature), utf8(text))
}
