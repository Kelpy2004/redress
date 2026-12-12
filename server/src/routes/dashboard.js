import { Router } from 'express'
import { Case } from '../models/case.js'
import { actionFor } from '../escalation/rules.js'

export const dashboardRouter = Router()
dashboardRouter.get('/', async (req, res) => {
  const owner = { userId: req.user._id }
  const [groups, active, recent] = await Promise.all([
    Case.aggregate([
      { $match: owner },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          amount: { $sum: '$amountInr' },
          recovered: { $sum: '$amountRecoveredInr' },
        },
      },
    ]),
    Case.find({ ...owner, status: { $in: ['open', 'escalated'] } }).lean(),
    Case.find(owner)
      .select('title company status updatedAt')
      .sort({ updatedAt: -1, _id: -1 })
      .limit(4)
      .lean(),
  ])
  const totals = { open: 0, escalated: 0, resolved: 0, abandoned: 0, atStake: 0, recovered: 0 }
  for (const group of groups) {
    totals[group._id] = group.count
    if (['open', 'escalated'].includes(group._id)) totals.atStake += group.amount
    if (group._id === 'resolved') totals.recovered += group.recovered
  }
  const now = new Date()
  const actions = []
  for (const complaint of active) {
    const action = actionFor(complaint, now)
    if (action)
      actions.push({
        id: complaint._id,
        title: complaint.title,
        company: complaint.company,
        ...action,
      })
  }
  actions.sort((a, b) => a.priority - b.priority || a.date.localeCompare(b.date))
  res.json({ totals, actions, recent })
})
