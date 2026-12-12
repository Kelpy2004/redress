import { randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import request from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { disconnectDb } from '../src/db.js'
import { connectTestDb } from './support/test-db.js'

const app = createApp({ jwtSecret: 'a dedicated signing secret for case tests' })
const mira = request.agent(app)
const ravi = request.agent(app)
const run = randomUUID()
const emails = [`mira-${run}@example.org`, `ravi-${run}@example.org`]
const owners = []
const filed = {
  type: 'filed',
  level: 'company',
  channel: 'email',
  date: '2026-12-01',
  reference: 'T-101',
}
const complaint = {
  title: 'Duplicate charge',
  company: 'Example Bank',
  sector: 'banking',
  description: 'My payment was collected twice.',
  desiredOutcome: 'refund',
  amountInr: 650,
  initialEvent: filed,
}

beforeAll(async () => {
  await connectTestDb()
  for (const [i, agent] of [mira, ravi].entries()) {
    const res = await agent
      .post('/api/auth/register')
      .send({ name: 'Tester', email: emails[i], password: 'private test account' })
      .expect(201)
    owners.push(new mongoose.Types.ObjectId(res.body.user.id))
  }
})

afterAll(async () => {
  if (mongoose.connection.db) {
    await mongoose.connection.db.collection('cases').deleteMany({ userId: { $in: owners } })
    await mongoose.connection.db.collection('users').deleteMany({ email: { $in: emails } })
  }
  await disconnectDb()
})

it('opens, filters, closes and deletes a complaint with its first ticket', async () => {
  const opened = await mira.post('/api/cases').send(complaint).expect(201)
  const path = '/api/cases/' + opened.body.case._id
  expect(opened.body.case.status).toBe('open')
  const fetched = await mira.get(path).expect(200)
  expect(fetched.body.case.events[0]).toMatchObject({
    reference: 'T-101',
    date: '2026-12-01T00:00:00.000Z',
  })
  const closed = await mira
    .patch(path)
    .send({ status: 'resolved', amountRecoveredInr: 650 })
    .expect(200)
  expect(closed.body.case.amountRecoveredInr).toBe(650)
  const filtered = await mira.get('/api/cases?status=resolved&sector=banking').expect(200)
  expect(filtered.body.cases.map((c) => c._id)).toContain(opened.body.case._id)
  const excluded = await mira.get('/api/cases?sector=insurance').expect(200)
  expect(excluded.body.cases).toHaveLength(0)
  await mira.patch(path).send({ status: 'abandoned', amountRecoveredInr: 0 }).expect(200)
  await mira.delete(path).expect(204)
  await mira.get(path).expect(404)
})

it('scopes reads, updates, event writes and deletion to the owner', async () => {
  const created = await mira.post('/api/cases').send(complaint).expect(201)
  const path = '/api/cases/' + created.body.case._id
  const events = path + '/events'
  const event = events + '/' + created.body.case.events[0]._id
  const missing = await ravi.get('/api/cases/000000000000000000000000').expect(404)
  const other = await ravi.get(path).expect(404)
  expect(other.body).toEqual(missing.body)
  expect((await ravi.get('/api/cases')).body.cases).toEqual([])
  await ravi.patch(path).send({ title: 'Changed' }).expect(404)
  await ravi.post(events).send(filed).expect(404)
  await ravi.patch(event).send({ note: 'Changed' }).expect(404)
  await ravi.delete(event).expect(404)
  await ravi.delete(path).expect(404)
  expect((await mira.get(path)).body.case).toEqual(created.body.case)
})

it('preserves concurrent contacts and edits or removes only the selected event', async () => {
  const created = await mira.post('/api/cases').send(complaint).expect(201)
  const path = '/api/cases/' + created.body.case._id
  await Promise.all(
    ['A', 'B'].map((reference) =>
      mira
        .post(path + '/events')
        .send({ ...filed, type: 'follow_up', reference })
        .expect(201),
    ),
  )
  const events = (await mira.get(path)).body.case.events
  expect(events.map((e) => e.reference).sort()).toEqual(['A', 'B', 'T-101'])
  const target = path + '/events/' + events.find((e) => e.reference === 'A')._id
  const edited = await mira.patch(target).send({ reference: 'A2' }).expect(200)
  expect(edited.body.case.events.map((e) => e.reference).sort()).toEqual(['A2', 'B', 'T-101'])
  const removed = await mira.delete(target).expect(200)
  expect(removed.body.case.events.map((e) => e.reference).sort()).toEqual(['B', 'T-101'])
  await mira.delete(target).expect(404)
})

it('requires a session and rejects invalid case, event, query and path inputs', async () => {
  expect((await request(app).get('/api/cases')).status).toBe(401)
  await mira.get('/api/cases/bad-id').expect(404)
  await mira.get('/api/cases?status=invalid').expect(400)
  const invalid = await mira
    .post('/api/cases')
    .send({ ...complaint, amountInr: -1 })
    .expect(400)
  expect(invalid.body.error.details.amountInr).toEqual(expect.any(String))
  await mira
    .post('/api/cases')
    .send({ ...complaint, userId: owners[1] })
    .expect(400)
  const created = await mira.post('/api/cases').send(complaint).expect(201)
  const path = '/api/cases/' + created.body.case._id
  await mira.patch(path).send({}).expect(400)
  await mira
    .post(path + '/events')
    .send({ ...filed, date: '2026-02-30' })
    .expect(400)
  await mira.delete(path + '/events/no-id').expect(404)
})

it('explains invalid numbers, dates and choices in plain words', async () => {
  const res = await mira
    .post('/api/cases')
    .send({
      ...complaint,
      sector: 'telecom',
      amountInr: -1,
      bankWaitDays: 30.5,
      causeDate: '2026-02-30',
    })
    .expect(400)
  expect(res.body.error.details).toEqual({
    sector: 'Choose one of the listed options.',
    amountInr: 'Enter 0 or more.',
    bankWaitDays: 'Enter a whole number.',
    causeDate: 'Enter a valid date.',
  })
  const short = await mira
    .post('/api/cases')
    .send({ ...complaint, bankWaitDays: 20, title: 'x'.repeat(161) })
    .expect(400)
  expect(short.body.error.details).toEqual({
    bankWaitDays: 'Enter 30 or more.',
    title: 'Use at most 160 characters.',
  })
})

it('answers a case with its escalation ladder from the stored response period', async () => {
  await mira
    .post('/api/cases')
    .send({ ...complaint, bankWaitDays: 20 })
    .expect(400)
    .expect((res) => expect(res.body.error.details).toHaveProperty('bankWaitDays'))
  const opened = await mira
    .post('/api/cases')
    .send({ ...complaint, bankWaitDays: 30, causeDate: '2026-11-28' })
    .expect(201)
  const fetched = await mira.get('/api/cases/' + opened.body.case._id).expect(200)
  expect(
    fetched.body.nextStep.ladder.map(({ name, opens, closes }) => [name, opens, closes]),
  ).toEqual([
    ['Company', '2026-12-01', null],
    ['RBI Ombudsman', '2026-12-31', '2027-03-31'],
    ['Consumer commission', null, '2028-11-28'],
  ])
  const listed = await mira.get('/api/cases').expect(200)
  const row = listed.body.cases.find((c) => c._id === opened.body.case._id)
  expect(row.nextStep.ladder[1]).toMatchObject({ name: 'RBI Ombudsman', opens: '2026-12-31' })
})

it('shows only the signed-in owner’s totals and overdue promises', async () => {
  const created = await ravi.post('/api/cases').send(complaint).expect(201)
  const path = '/api/cases/' + created.body.case._id
  await ravi
    .post(path + '/events')
    .send({ ...filed, type: 'promise', date: '2020-01-01', promisedBy: '2020-01-08' })
    .expect(201)
  const first = await ravi.get('/api/dashboard').expect(200)
  expect(first.body).toMatchObject({
    totals: { open: 1, atStake: 650, recovered: 0 },
    actions: [{ id: created.body.case._id, reason: 'Promise overdue' }],
  })
  await ravi.patch(path).send({ status: 'resolved', amountRecoveredInr: 600 }).expect(200)
  const final = await ravi.get('/api/dashboard').expect(200)
  expect(final.body).toMatchObject({
    totals: { open: 0, resolved: 1, atStake: 0, recovered: 600 },
    recent: [{ _id: created.body.case._id, status: 'resolved', company: 'Example Bank' }],
    actions: [],
  })
})
