import { connectDb } from '../../src/db.js'

export async function connectTestDb() {
  if (!process.env.MONGODB_URI_TEST) process.loadEnvFile(new URL('../../.env', import.meta.url))
  const uri = process.env.MONGODB_URI_TEST
  if (new URL(uri).pathname !== '/redress_test') throw new Error('Expected redress_test database')
  await connectDb(uri)
}
