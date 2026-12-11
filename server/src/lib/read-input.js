import { HttpError } from './http-error.js'

export function readInput(schema, input, message = 'Check the supplied fields.') {
  const result = schema.safeParse(input)
  if (result.success) return result.data
  const details = {}
  for (const issue of result.error.issues) {
    const field = issue.path.join('.') || 'request'
    details[field] ??= issue.message
  }
  throw new HttpError(400, message, details)
}
