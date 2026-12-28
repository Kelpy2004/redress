import { z } from 'zod'
import type { Message } from './draft.ts'

const settings = z.object({
  AI_URL: z.url(),
  AI_MODEL: z.string().min(1),
  AI_KEY: z.string().min(1),
})

const completion = z.object({
  choices: z
    .array(z.object({ finish_reason: z.string(), message: z.object({ content: z.string() }) }))
    .min(1),
})

// the request format most model services accept, so changing provider is a change of settings
export async function askModel(messages: Message[]): Promise<string> {
  const { data: env, error } = settings.safeParse(process.env)
  if (error) throw new Error(`Missing model settings:\n${z.prettifyError(error)}`)

  const response = await fetch(`${env.AI_URL}/chat/completions`, {
    method: 'POST',
    headers: { authorization: `Bearer ${env.AI_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model: env.AI_MODEL, messages }),
    signal: AbortSignal.timeout(300_000),
  })
  if (!response.ok) {
    throw new Error(`The model answered ${response.status}: ${await response.text()}`)
  }
  const [choice] = completion.parse(await response.json()).choices
  if (choice!.finish_reason !== 'stop') {
    throw new Error(`The model stopped early: ${choice!.finish_reason}`)
  }
  return choice!.message.content
}
