import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { isTest } from '../config/env.js';
import { login, me, register } from '../controllers/auth.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AppError } from '../utils/AppError.js';
import { loginSchema, registerSchema } from '../validators/auth.schemas.js';

const router = Router();

// Slow down password guessing: max 20 login/register attempts per 15 min per IP.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => isTest,
  // Go through the central error handler so 429s use the same JSON shape (incl. requestId).
  handler: (_req, _res, next, options) =>
    next(new AppError(options.statusCode, 'Too many attempts, please try again in a few minutes')),
});

router.post('/register', authLimiter, validate({ body: registerSchema }), register);
router.post('/login', authLimiter, validate({ body: loginSchema }), login);
router.get('/me', requireAuth, me);

export default router;
