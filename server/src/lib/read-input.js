import { HttpError } from './http-error.js'

export function readInput(schema, input, message = 'Check the supplied fields.') {
  // Zod's default for a missing field ("expected string, received undefined") reads like a type error.
  const result = schema.safeParse(input, {
    error: (issue) => (issue.input === undefined ? 'This field is required.' : undefined),
  })
  if (result.success) return result.data
  const details = {}
  for (const issue of result.error.issues) {
    const field = issue.path.join('.') || 'request'
    details[field] ??= issue.message
  }
  throw new HttpError(400, message, details)
}
