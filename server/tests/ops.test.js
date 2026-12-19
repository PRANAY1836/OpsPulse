import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from './helpers.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('GET /api/health (readiness probe)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('returns 200 with DB status and uptime when MongoDB is connected', async () => {
    const res = await request(app).get('/api/health').expect(200);

    expect(res.body.data).toEqual({ status: 'ok', db: 'connected', uptimeSeconds: expect.any(Number) });
    expect(res.body.data.uptimeSeconds).toBeGreaterThanOrEqual(0);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('returns 503 when MongoDB is disconnected', async () => {
    vi.spyOn(mongoose.connection, 'readyState', 'get').mockReturnValue(0);

    const res = await request(app).get('/api/health').expect(503);
    expect(res.body.data).toMatchObject({ status: 'unavailable', db: 'disconnected' });
  });
});

describe('X-Request-Id correlation', () => {
  it('generates a UUID when the client sends none', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-request-id']).toMatch(UUID);
  });

  it('gives every request its own id', async () => {
    const a = await request(app).get('/api/health');
    const b = await request(app).get('/api/health');
    expect(a.headers['x-request-id']).not.toBe(b.headers['x-request-id']);
  });

  it('reuses a valid incoming X-Request-Id', async () => {
    const res = await request(app).get('/api/health').set('X-Request-Id', 'lb-trace.42:abc');
    expect(res.headers['x-request-id']).toBe('lb-trace.42:abc');
  });

  it('replaces an incoming id that is too long or has unsafe characters', async () => {
    const tooLong = await request(app).get('/api/health').set('X-Request-Id', 'x'.repeat(200));
    const unsafe = await request(app).get('/api/health').set('X-Request-Id', 'abc def<script>');
    expect(tooLong.headers['x-request-id']).toMatch(UUID);
    expect(unsafe.headers['x-request-id']).toMatch(UUID);
  });

  it('includes the same requestId in JSON error responses, without a stack trace', async () => {
    const res = await request(app).get('/api/nope').set('X-Request-Id', 'trace-123').expect(404);

    expect(res.body.error).toEqual({ message: 'Route not found: GET /api/nope', requestId: 'trace-123' });
    expect(JSON.stringify(res.body)).not.toMatch(/stack|at .*\.js/);
  });

  it('includes requestId on validation and auth errors too', async () => {
    const auth = await request(app).get('/api/incidents').expect(401);
    expect(auth.body.error.requestId).toBe(auth.headers['x-request-id']);

    const invalid = await request(app).post('/api/auth/login').send({}).expect(400);
    expect(invalid.body.error.requestId).toBe(invalid.headers['x-request-id']);
    expect(invalid.body.error.details.length).toBeGreaterThan(0);
  });
});

describe('proxy & CORS settings', () => {
  it('trusts exactly one proxy hop (Render) so rate limiting sees the real client IP', () => {
    expect(app.get('trust proxy')).toBe(1);
  });

  it('exposes X-Request-Id to browser JavaScript', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
    expect(res.headers['access-control-expose-headers']).toMatch(/X-Request-Id/);
  });
});
