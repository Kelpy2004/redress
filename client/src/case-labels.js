export const sectors = {
  banking: 'Banking & payments',
  insurance: 'Insurance',
  ecommerce: 'Online shopping',
  airline: 'Air travel',
  other: 'Other',
}
export const statuses = {
  open: 'Open',
  escalated: 'Escalated',
  resolved: 'Resolved',
  abandoned: 'Abandoned',
}
export const types = {
  filed: 'Complaint filed',
  reply: 'Company reply',
  promise: 'Promise made',
  follow_up: 'Follow-up',
  escalated: 'Escalation filed',
  resolved: 'Resolution',
}
export const levels = {
  company: 'Company',
  ombudsman: 'Ombudsman',
  helpline: 'Consumer helpline',
  airsewa: 'AirSewa',
  commission: 'Consumer commission',
}
export const channels = {
  email: 'Email',
  phone: 'Phone',
  chat: 'Chat',
  portal: 'Portal',
  letter: 'Letter',
  in_person: 'In person',
}
export const outcomes = {
  refund: 'Refund',
  replacement: 'Replacement',
  repair: 'Repair',
  service: 'Service',
  other: 'Other',
}
export const money = (value) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value || 0)
// en-CA formats as YYYY-MM-DD, the value a date input expects.
export const todayInIndia = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
export const displayDate = (value) =>
  value
    ? new Intl.DateTimeFormat('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(new Date(value))
    : '—'
