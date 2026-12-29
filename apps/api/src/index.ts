import { Pool } from 'pg'
import { z } from 'zod'
import { buildApp } from './app.ts'
import { asDevice, onPool } from './database.ts'

const { DATABASE_URL, ORIGIN, PORT, SITE } = z
  .object({
    DATABASE_URL: z.url(),
    // the address devices use. every request is signed for it
    ORIGIN: z.url().transform((url) => new URL(url).origin),
    PORT: z.coerce.number().default(5100),
    // the folder with the built web app
    SITE: z.string().optional(),
  })
  .parse(process.env)

const pool = new Pool({ connectionString: DATABASE_URL })
await buildApp(asDevice(onPool(pool)), ORIGIN, SITE).listen({ port: PORT, host: '0.0.0.0' })
