import { User } from '../models/User.js';

/** Lightweight list used by the "assignee" dropdown. */
export async function listUsers(_req, res) {
  const users = await User.find().select('name email').sort({ name: 1 }).lean();
  res.json({ data: users });
}
