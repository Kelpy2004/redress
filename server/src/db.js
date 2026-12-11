import mongoose from 'mongoose'

export function connectDb(uri) {
  return mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 })
}

export function disconnectDb() {
  return mongoose.disconnect()
}

export function isDbConnected() {
  return mongoose.connection.readyState === mongoose.ConnectionStates.connected
}
