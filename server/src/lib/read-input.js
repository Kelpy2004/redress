import { HttpError } from './http-error.js'

// Zod's own messages ("Too small: expected string to have >=8 characters") read like a type
// error, and the client shows them under the field. Anything not covered keeps Zod's wording.
function plainMessage(issue) {
  if (issue.input === undefined) return 'This field is required.'
  const text = issue.origin === 'string'
  switch (issue.code) {
    case 'too_small':
      if (text)
        return issue.minimum === 1
          ? 'This field is required.'
          : `Use at least ${issue.minimum} characters.`
      return `Enter ${issue.minimum} or more.`
    case 'too_big':
      return text ? `Use at most ${issue.maximum} characters.` : `Enter ${issue.maximum} or less.`
    case 'invalid_format':
      return issue.format === 'email' ? 'Enter a valid email address.' : undefined
    case 'invalid_value':
      return 'Choose one of the listed options.'
    case 'invalid_type':
      if (issue.expected === 'int') return 'Enter a whole number.'
      return issue.expected === 'number' ? 'Enter a number.' : undefined
  }
}

export function readInput(schema, input, message = 'Check the supplied fields.') {
  const result = schema.safeParse(input, { error: plainMessage })
  if (result.success) return result.data
  const details = {}
  for (const issue of result.error.issues) {
    const field = issue.path.join('.') || 'request'
    details[field] ??= issue.message
  }
  throw new HttpError(400, message, details)
}
