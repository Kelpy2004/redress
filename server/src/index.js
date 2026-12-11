import { fileURLToPath } from 'node:url'
import { createApp } from './app.js'
import { loadConfig } from './config.js'
import { connectDb, disconnectDb } from './db.js'
import { User } from './models/user.js'

let config
try {
  config = loadConfig()
} catch (err) {
  console.error(err.message)
  process.exit(1)
}

try {
  await connectDb(config.MONGODB_URI)
  await User.init()
} catch (err) {
  console.error(`Could not connect to MongoDB: ${err.message}`)
  process.exit(1)
}

const clientDist =
  config.NODE_ENV === 'production'
    ? fileURLToPath(new URL('../../client/dist', import.meta.url))
    : undefined

const server = createApp({
  clientDist,
  jwtSecret: config.JWT_SECRET,
  secureCookies: config.NODE_ENV === 'production',
}).listen(config.PORT, () => {
  console.info(`API listening on http://localhost:${config.PORT}`)
})

async function shutdown() {
  server.close()
  await disconnectDb()
}

process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
