import request from 'supertest';
import { createApp } from '../src/app.js';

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
