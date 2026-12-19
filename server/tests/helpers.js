import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Incident } from '../src/models/Incident.js';

export const app = createApp();

let counter = 0;

/** Registers a fresh user and returns { user, token, auth } where auth is the header value. */
export async function createUser(overrides = {}) {
  counter += 1;
  const body = {
    name: `User ${counter}`,
    email: `user${counter}@example.com`,
    password: 'Password123!',
    ...overrides,
  };
  const res = await request(app).post('/api/auth/register').send(body).expect(201);
  const { user, token } = res.body.data;
  return { user, token, auth: `Bearer ${token}` };
}

export const validIncident = {
  title: 'API latency spike',
  description: 'p95 latency above 2s',
  service: 'payments-api',
  severity: 'SEV2',
};

export async function createIncident(auth, overrides = {}) {
  const res = await request(app)
    .post('/api/incidents')
    .set('Authorization', auth)
    .send({ ...validIncident, ...overrides })
    .expect(201);
  return res.body.data;
}

const MINUTE = 60 * 1000;

/**
 * Rewrites timestamps directly in MongoDB (bypassing Mongoose timestamps) so tests
 * can create incidents that were reported / resolved N minutes ago.
 */
export async function backdate(id, { createdMinutesAgo, resolvedAfterMinutes, status }) {
  const createdAt = new Date(Date.now() - createdMinutesAgo * MINUTE);
  const $set = { createdAt };
  if (resolvedAfterMinutes !== undefined) {
    $set.resolvedAt = new Date(createdAt.getTime() + resolvedAfterMinutes * MINUTE);
    $set.status = 'resolved';
  }
  if (status) $set.status = status;
  await Incident.collection.updateOne({ _id: new mongoose.Types.ObjectId(String(id)) }, { $set });
}
