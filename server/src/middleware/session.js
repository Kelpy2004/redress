import { errors, jwtVerify } from 'jose'
import { HttpError } from '../lib/http-error.js'
import { User } from '../models/user.js'

export function requireSession(key) {
  return async (req, _res, next) => {
    const token = req.cookies.session
    if (typeof token !== 'string') throw new HttpError(401, 'Please sign in.')
    let subject
    try {
      const { payload } = await jwtVerify(token, key, {
        algorithms: ['HS256'],
        requiredClaims: ['sub', 'exp'],
      })
      subject = payload.sub
    } catch (err) {
      if (err instanceof errors.JOSEError) throw new HttpError(401, 'Please sign in.')
      throw err
    }
    req.user = await User.findById(subject)
    if (!req.user) throw new HttpError(401, 'Please sign in.')
    next()
  }
}
