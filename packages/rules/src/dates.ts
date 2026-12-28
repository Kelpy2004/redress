export const periodPattern = /^(\d+) (business day|day|week|month|year)s?$/

// plain dates only, a filing deadline has no time of day
export function addPeriod(date: string, period: string, holidays: string[] = []): string {
  const [, amount, unit] = period.match(periodPattern)!
  let day = Temporal.PlainDate.from(date)
  // 31 jan + 1 month clamps to 28/29 feb
  if (unit !== 'business day') return day.add({ [`${unit}s`]: Number(amount) }).toString()

  let left = Number(amount)
  while (left > 0) {
    day = day.add({ days: 1 })
    if (day.dayOfWeek <= 5 && !holidays.includes(day.toString())) left--
  }
  return day.toString()
}
