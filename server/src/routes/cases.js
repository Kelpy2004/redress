import { Router } from 'express'
import mongoose from 'mongoose'
import { z } from 'zod'
import {
  Case,
  channels,
  desiredOutcomes,
  eventTypes,
  levels,
  replyOutcomes,
  sectors,
  statuses,
} from '../models/case.js'
import { HttpError } from '../lib/http-error.js'
import { readInput } from '../lib/read-input.js'
import { nextStep } from '../escalation/rules.js'

const date = z
  .union([z.iso.date(), z.iso.datetime({ offset: true })], {
    error: (issue) => (issue.input === undefined ? undefined : 'Enter a valid date.'),
  })
  .transform((value) => new Date(value))
const event = z.strictObject({
  type: z.enum(eventTypes),
  level: z.enum(levels),
  channel: z.enum(channels),
  date,
  reference: z.string().trim().max(200).optional(),
  note: z.string().trim().max(4000).optional(),
  promisedBy: date.nullable().optional(),
  outcome: z.enum(replyOutcomes).nullable().optional(),
})
const fields = z.strictObject({
  title: z.string().trim().min(1).max(160),
  company: z.string().trim().min(1).max(160),
  sector: z.enum(sectors),
  description: z.string().trim().min(1).max(8000),
  desiredOutcome: z.enum(desiredOutcomes),
  amountInr: z.number().nonnegative().optional(),
  causeDate: date.nullable().optional(),
  bankWaitDays: z.number().int().min(30).max(3650).nullable().optional(),
})
const opening = fields.extend({
  initialEvent: event.extend({ type: z.literal('filed') }).optional(),
})
const filters = z.strictObject({
  status: z.enum(statuses).optional(),
  sector: z.enum(sectors).optional(),
})
const hasChanges = (changes) => Object.keys(changes).length > 0
const casePatch = fields
  .extend({ status: z.enum(statuses), amountRecoveredInr: z.number().nonnegative() })
  .partial()
  .refine(hasChanges, 'Supply at least one field.')
const eventPatch = event.partial().refine(hasChanges, 'Supply at least one field.')

export const casesRouter = Router()

function ownedCase(req) {
  return { _id: req.params.id, userId: req.user._id }
}

function caseNotFound() {
  return new HttpError(404, 'Case not found.')
}

function checkId(_req, _res, next, value) {
  if (!mongoose.isObjectIdOrHexString(value)) throw caseNotFound()
  next()
}
casesRouter.param('id', checkId)
casesRouter.param('eventId', checkId)

casesRouter.get('/', async (req, res) => {
  const filtersApplied = readInput(filters, req.query)
  const cases = await Case.find({ userId: req.user._id, ...filtersApplied }).sort({
    updatedAt: -1,
    _id: -1,
  })
  res.json({ cases: cases.map((c) => ({ ...c.toJSON(), nextStep: nextStep(c) })) })
})

casesRouter.post('/', async (req, res) => {
  const { initialEvent, ...complaint } = readInput(opening, req.body)
  const created = await Case.create({
    ...complaint,
    userId: req.user._id,
    events: initialEvent ? [initialEvent] : [],
    // only sample accounts have one, so their cases go when the account does
    expiresAt: req.user.expiresAt,
  })
  res.status(201).json({ case: created })
})

casesRouter.get('/:id', async (req, res) => {
  const found = await Case.findOne(ownedCase(req)).orFail(caseNotFound)
  res.json({ case: found, nextStep: nextStep(found) })
})

async function updateCase(req, update) {
  const filter = ownedCase(req)
  if (req.params.eventId) filter['events._id'] = req.params.eventId
  return Case.findOneAndUpdate(filter, update, {
    returnDocument: 'after',
    runValidators: true,
  }).orFail(caseNotFound)
}

casesRouter.patch('/:id', async (req, res) => {
  const changes = readInput(casePatch, req.body)
  res.json({ case: await updateCase(req, { $set: changes }) })
})

casesRouter.delete('/:id', async (req, res) => {
  await Case.findOneAndDelete(ownedCase(req)).orFail(caseNotFound)
  res.sendStatus(204)
})

casesRouter.post('/:id/events', async (req, res) => {
  const contact = readInput(event, req.body)
  res.status(201).json({ case: await updateCase(req, { $push: { events: contact } }) })
})

casesRouter.patch('/:id/events/:eventId', async (req, res) => {
  const changes = readInput(eventPatch, req.body)
  const set = Object.fromEntries(
    Object.entries(changes).map(([field, value]) => [`events.$.${field}`, value]),
  )
  res.json({ case: await updateCase(req, { $set: set }) })
})

casesRouter.delete('/:id/events/:eventId', async (req, res) => {
  res.json({ case: await updateCase(req, { $pull: { events: { _id: req.params.eventId } } }) })
})
