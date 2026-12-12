import mongoose from 'mongoose'

export const sectors = ['banking', 'insurance', 'ecommerce', 'airline', 'other']
export const statuses = ['open', 'escalated', 'resolved', 'abandoned']
export const desiredOutcomes = ['refund', 'replacement', 'repair', 'service', 'other']
export const eventTypes = ['filed', 'reply', 'promise', 'follow_up', 'escalated', 'resolved']
export const levels = ['company', 'ombudsman', 'helpline', 'airsewa', 'commission']
export const channels = ['email', 'phone', 'chat', 'portal', 'letter', 'in_person']
export const replyOutcomes = ['rejected', 'partial', 'accepted']

const eventSchema = new mongoose.Schema({
  type: { type: String, enum: eventTypes, required: true },
  level: { type: String, enum: levels, required: true },
  date: { type: Date, required: true },
  channel: { type: String, enum: channels, required: true },
  reference: String,
  note: String,
  promisedBy: Date,
  outcome: { type: String, enum: replyOutcomes },
})

const caseSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, required: true },
    title: { type: String, required: true },
    company: { type: String, required: true },
    sector: { type: String, enum: sectors, required: true },
    description: { type: String, required: true },
    desiredOutcome: { type: String, enum: desiredOutcomes, required: true },
    amountInr: { type: Number, min: 0 },
    causeDate: Date,
    bankWaitDays: { type: Number, min: 30 },
    status: { type: String, enum: statuses, default: 'open' },
    amountRecoveredInr: { type: Number, min: 0, default: 0 },
    events: [eventSchema],
    expiresAt: Date,
  },
  { timestamps: true, versionKey: false },
)

caseSchema.index({ userId: 1, status: 1, updatedAt: -1 })
caseSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })
export const Case = mongoose.model('Case', caseSchema)
