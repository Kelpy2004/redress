import mongoose from 'mongoose'

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  passwordHash: { type: String, required: true, select: false },
  createdAt: { type: Date, default: Date.now },
  sample: Boolean,
  expiresAt: Date,
})

// MongoDB removes a document once its expiresAt has passed. Only sample accounts have one.
userSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export const User = mongoose.model('User', userSchema)
