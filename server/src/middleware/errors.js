import { HttpError } from '../lib/http-error.js'

export function notFound(req, _res, next) {
  next(new HttpError(404, `No route for ${req.method} ${req.originalUrl}`))
}

// Express recognises error middleware by its four parameters, so _next has to stay.
export function errorHandler(err, _req, res, _next) {
  const status = err.status ?? 500
  if (status >= 500) console.error(err)

  res.status(status).json({
    error: {
      message: status >= 500 ? 'Something went wrong on our side.' : err.message,
      details: err instanceof HttpError ? err.details : undefined,
    },
  })
}
