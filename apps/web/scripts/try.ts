import { fileURLToPath } from 'node:url'
import { embedded } from '../../api/scripts/embedded.ts'
import { buildApp } from '../../api/src/app.ts'
import { asDevice } from '../../api/src/database.ts'

// The built app, the API and a database in one process. Give it a folder to keep the database in.
const port = Number(process.env.PORT ?? 5100)
const { begin } = await embedded(process.argv[2])
const site = fileURLToPath(new URL('../out', import.meta.url))
await buildApp(asDevice(begin), `http://localhost:${port}`, site).listen({ port })
