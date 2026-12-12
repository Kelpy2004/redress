import { HttpError } from '../lib/http-error.js'

export function notFound(req, _res, next) {
  next(new HttpError(404, `No route for ${req.method} ${req.originalUrl}`))
}

// Express recognises error middleware by its four parameters, so _next has to stay.
export function errorHandler(err, _req, res, _next) {
  const status = err.status ?? 500
  if (status >= 500) console.error(err)

  let message = err.message
  if (status >= 500) message = 'Something went wrong on our side.'
  // express.json() reports a bad body with the parser's own message, which means nothing to a user.
  else if (err.type === 'entity.parse.failed') message = 'The request body is not valid JSON.'

  res.status(status).json({
    error: {
      message,
      details: err instanceof HttpError ? err.details : undefined,
    },
  })
}
