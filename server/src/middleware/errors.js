import { HttpError } from '../lib/http-error.js'

export function notFound(req, _res, next) {
  next(new HttpError(404, `No route for ${req.method} ${req.originalUrl}`))
}

// express needs all 4 params to see this as error middleware, keep _next
export function errorHandler(err, _req, res, _next) {
  const status = err.status ?? 500
  if (status >= 500) console.error(err)

  let message = err.message
  if (status >= 500) message = 'Something went wrong on our side.'
  // json parser's own message means nothing to a user
  else if (err.type === 'entity.parse.failed') message = 'The request body is not valid JSON.'

  res.status(status).json({
    error: {
      message,
      details: err instanceof HttpError ? err.details : undefined,
    },
  })
}
