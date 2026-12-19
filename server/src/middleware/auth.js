import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';

/**
 * Protects a route: expects "Authorization: Bearer <jwt>".
 * On success the logged-in user document is available as req.user.
 * (Express 5 forwards errors thrown in async middleware to the error handler.)
 */
export async function requireAuth(req, _res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new AppError(401, 'Authentication required');
  }

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw new AppError(401, 'Invalid or expired token');
  }

  const user = await User.findById(payload.sub);
  if (!user) {
    throw new AppError(401, 'User no longer exists');
  }

  req.user = user;
  next();
}
