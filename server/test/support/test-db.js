import { connectDb } from '../../src/db.js'
import { Case } from '../../src/models/case.js'
import { User } from '../../src/models/user.js'

export async function connectTestDb() {
  if (!process.env.MONGODB_URI_TEST) process.loadEnvFile(new URL('../../.env', import.meta.url))
  const uri = process.env.MONGODB_URI_TEST
  if (new URL(uri).pathname !== '/redress_test') throw new Error('Expected redress_test database')
  await connectDb(uri)
  // ci starts with an empty db, so wait for the indexes or the unique email check can race
  await Promise.all([User.init(), Case.init()])
}
