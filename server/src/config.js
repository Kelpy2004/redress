import { z } from 'zod'

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().min(1),
  MONGODB_URI_TEST: z.string().min(1).optional(),
  JWT_SECRET: z.string().min(32),
})

export function loadConfig(env = process.env) {
  const result = envSchema.safeParse(env)
  if (!result.success) {
    throw new Error(`Invalid environment settings:\n${z.prettifyError(result.error)}`)
  }
  return result.data
}
