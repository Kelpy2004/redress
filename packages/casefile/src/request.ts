import { z } from 'zod'
import { card, type Device, idOf } from './device.ts'
import { hashOf, Refused, sign, signed, verify } from './signed.ts'

const requestBody = z.strictObject({
  type: z.literal('request'),
  card,
  // without this, a server you talk to could pass your request on to another one
  origin: z.string(),
  method: z.string(),
  path: z.string(),
  at: z.number(),
  body: z.string(),
})
export type SignedRequest = Omit<z.infer<typeof requestBody>, 'type' | 'card'>

const maxAge = 5 * 60_000

export async function signRequest({ card, signing }: Device, request: SignedRequest) {
  const body = await hashOf(request.body)
  const { text, signature } = await sign({ type: 'request', card, ...request, body }, signing)
  return `Device ${btoa(JSON.stringify({ text, signature }))}`
}

function read(header: string) {
  try {
    const request = signed.parse(JSON.parse(atob(header.replace(/^Device /, ''))))
    return { request, body: requestBody.parse(JSON.parse(request.text)) }
  } catch {
    throw new Refused('The request is not signed.')
  }
}

// the id of the device that signed this request
export async function signerOf(header: string, expected: SignedRequest): Promise<string> {
  const { request, body } = read(header)
  if (!(await verify(request, body.card.signing))) throw new Refused('The signature is wrong.')
  if (Math.abs(expected.at - body.at) > maxAge) {
    throw new Refused('The request is too old, or the clock on the device is wrong.')
  }
  const matches =
    body.origin === expected.origin &&
    body.method === expected.method &&
    body.path === expected.path &&
    body.body === (await hashOf(expected.body))
  if (!matches) throw new Refused('The signature is for another request.')
  return idOf(body.card)
}
