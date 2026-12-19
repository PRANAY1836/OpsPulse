import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';

function signToken(user) {
  // "sub" (subject) is the standard JWT claim for "who this token is about".
  return jwt.sign({ sub: user.id }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

export async function register(req, res) {
  const { name, email, password } = req.valid.body;

  const exists = await User.exists({ email });
  if (exists) {
    throw new AppError(409, 'An account with this email already exists');
  }

  const user = await User.create({ name, email, password });
  res.status(201).json({ data: { user, token: signToken(user) } });
}

export async function login(req, res) {
  const { email, password } = req.valid.body;

  const user = await User.findOne({ email }).select('+password');
  // Same message for "no user" and "wrong password" so we don't reveal which emails exist.
  if (!user || !(await user.comparePassword(password))) {
    throw new AppError(401, 'Invalid email or password');
  }

  res.json({ data: { user, token: signToken(user) } });
}

export function me(req, res) {
  res.json({ data: { user: req.user } });
}
