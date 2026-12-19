import mongoose from 'mongoose';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { Incident } from '../src/models/Incident.js';
import { app, createIncident, createUser } from './helpers.js';

const HOUR = 60 * 60 * 1000;

describe('GET /api/stats/summary', () => {
  it('returns zeroed stats for an empty database', async () => {
    const { auth } = await createUser();
    const res = await request(app).get('/api/stats/summary').set('Authorization', auth).expect(200);

    expect(res.body.data.totals).toEqual({ total: 0, active: 0, resolved: 0 });
    expect(res.body.data.mttrMinutes.overall).toBeNull();
    expect(res.body.data.trend).toHaveLength(7);
  });

  it('computes counts, MTTR and top services', async () => {
    const { auth } = await createUser();
    const a = await createIncident(auth, { severity: 'SEV1', service: 'payments-api' });
    const b = await createIncident(auth, { severity: 'SEV1', service: 'payments-api' });
    await createIncident(auth, { severity: 'SEV3', service: 'search' });

    // Resolve a in 1h and b in 3h -> SEV1 MTTR = 2h = 120 min
    const now = Date.now();
    await Incident.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(a._id) },
      { $set: { status: 'resolved', createdAt: new Date(now - HOUR), resolvedAt: new Date(now) } },
    );
    await Incident.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(b._id) },
      { $set: { status: 'resolved', createdAt: new Date(now - 3 * HOUR), resolvedAt: new Date(now) } },
    );

    const res = await request(app).get('/api/stats/summary').set('Authorization', auth).expect(200);
    const stats = res.body.data;

    expect(stats.totals).toEqual({ total: 3, active: 1, resolved: 2 });
    expect(stats.byStatus).toEqual({ open: 1, investigating: 0, monitoring: 0, resolved: 2 });
    expect(stats.openBySeverity).toEqual({ SEV1: 0, SEV2: 0, SEV3: 1, SEV4: 0 });
    expect(stats.mttrMinutes.bySeverity.SEV1).toBe(120);
    expect(stats.mttrMinutes.overall).toBe(120);
    expect(stats.topServices[0]).toEqual({ service: 'payments-api', total: 2, open: 0 });
    expect(stats.trend.reduce((sum, d) => sum + d.count, 0)).toBe(3);
  });
});

describe('misc routes', () => {
  it('GET /api/health reports DB status', async () => {
    const res = await request(app).get('/api/health').expect(200);
    expect(res.body.data).toMatchObject({ status: 'ok', db: 'connected' });
  });

  it('unknown routes return a JSON 404', async () => {
    const res = await request(app).get('/api/nope').expect(404);
    expect(res.body.error.message).toMatch(/Route not found/);
    expect(res.body.error.requestId).toEqual(expect.any(String));
  });

  it('GET /api/users lists users without passwords', async () => {
    const { auth } = await createUser({ name: 'Zed' });
    const res = await request(app).get('/api/users').set('Authorization', auth).expect(200);
    expect(res.body.data[0]).toMatchObject({ name: 'Zed' });
    expect(res.body.data[0].password).toBeUndefined();
  });
});
