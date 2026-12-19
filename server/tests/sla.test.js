import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { computeSla } from '../src/utils/sla.js';
import { app, backdate, createIncident, createUser } from './helpers.js';

const MINUTE = 60 * 1000;
const NOW = new Date('2026-01-01T12:00:00Z');
const minutesBefore = (minutes) => new Date(NOW.getTime() - minutes * MINUTE);

describe('computeSla (unit)', () => {
  const active = (severity, minutesAgo) => ({ severity, status: 'open', createdAt: minutesBefore(minutesAgo), resolvedAt: null });

  it.each([
    ['SEV1', 30, 'within_sla'], // 50% of 60 min
    ['SEV1', 45, 'at_risk'], // exactly 75% -> at risk
    ['SEV1', 60, 'at_risk'], // exactly at the target is not yet breached
    ['SEV1', 61, 'breached'],
    ['SEV2', 179, 'within_sla'], // < 75% of 240
    ['SEV3', 1100, 'at_risk'], // 76% of 1440
    ['SEV4', 5000, 'breached'], // > 4320
  ])('active %s reported %i min ago -> %s', (severity, minutesAgo, expected) => {
    expect(computeSla(active(severity, minutesAgo), NOW).slaStatus).toBe(expected);
  });

  it('returns target and elapsed minutes', () => {
    expect(computeSla(active('SEV2', 90), NOW)).toEqual({ slaTargetMinutes: 240, elapsedMinutes: 90, slaStatus: 'within_sla' });
  });

  it('judges resolved incidents by time-to-resolve, not by now', () => {
    const resolved = (minutesToResolve) => ({
      severity: 'SEV1',
      status: 'resolved',
      createdAt: minutesBefore(10_000),
      resolvedAt: new Date(minutesBefore(10_000).getTime() + minutesToResolve * MINUTE),
    });
    expect(computeSla(resolved(60), NOW)).toMatchObject({ slaStatus: 'met', elapsedMinutes: 60 });
    expect(computeSla(resolved(61), NOW)).toMatchObject({ slaStatus: 'breached', elapsedMinutes: 61 });
  });
});

describe('SLA in the incidents API', () => {
  let user;
  const ids = {};

  beforeEach(async () => {
    user = await createUser();
    const make = async (key, title, severity = 'SEV1') => {
      ids[key] = (await createIncident(user.auth, { title, severity }))._id;
    };
    await make('within', 'Within SLA');
    await make('atRisk', 'At risk');
    await make('breached', 'Breached');
    await make('met', 'Resolved in time');
    await make('missed', 'Resolved too late');

    await backdate(ids.within, { createdMinutesAgo: 20 });
    await backdate(ids.atRisk, { createdMinutesAgo: 50 });
    await backdate(ids.breached, { createdMinutesAgo: 120 });
    await backdate(ids.met, { createdMinutesAgo: 600, resolvedAfterMinutes: 30 });
    await backdate(ids.missed, { createdMinutesAgo: 600, resolvedAfterMinutes: 90 });
  });

  const list = (query = {}) =>
    request(app).get('/api/incidents').query({ limit: 50, ...query }).set('Authorization', user.auth).expect(200);

  it('adds SLA fields to every listed incident', async () => {
    const res = await list();
    const byTitle = Object.fromEntries(res.body.data.map((i) => [i.title, i]));

    expect(byTitle['Within SLA']).toMatchObject({ slaStatus: 'within_sla', slaTargetMinutes: 60 });
    expect(byTitle['At risk'].slaStatus).toBe('at_risk');
    expect(byTitle.Breached.slaStatus).toBe('breached');
    expect(byTitle['Resolved in time']).toMatchObject({ slaStatus: 'met', elapsedMinutes: 30 });
    expect(byTitle['Resolved too late']).toMatchObject({ slaStatus: 'breached', elapsedMinutes: 90 });
  });

  it('filters by SLA status in MongoDB (same rules as the badges)', async () => {
    const titles = async (query) => (await list(query)).body.data.map((i) => i.title).sort();

    expect(await titles({ sla: 'breached' })).toEqual(['Breached', 'Resolved too late']);
    expect(await titles({ sla: 'breached', active: 'true' })).toEqual(['Breached']);
    expect(await titles({ sla: 'at_risk' })).toEqual(['At risk']);
    expect(await titles({ sla: 'within_sla' })).toEqual(['Within SLA']);
    expect(await titles({ sla: 'met' })).toEqual(['Resolved in time']);
  });

  it('rejects an unknown SLA filter', async () => {
    await request(app).get('/api/incidents?sla=late').set('Authorization', user.auth).expect(400);
  });

  it('includes SLA fields on the detail endpoint', async () => {
    const res = await request(app).get(`/api/incidents/${ids.atRisk}`).set('Authorization', user.auth).expect(200);
    expect(res.body.data).toMatchObject({ slaStatus: 'at_risk', slaTargetMinutes: 60, elapsedMinutes: 50 });
  });

  it('reports SLA compliance % and active breaches in /api/stats/summary', async () => {
    const res = await request(app).get('/api/stats/summary').set('Authorization', user.auth).expect(200);

    expect(res.body.data.sla).toEqual({
      compliancePercent: 50, // 1 of 2 resolved incidents met the SLA
      resolvedTotal: 2,
      resolvedWithinSla: 1,
      activeBreaches: 1,
      activeAtRisk: 1,
    });
  });

  it('rounds compliance to one decimal place', async () => {
    const extra = await createIncident(user.auth, { severity: 'SEV1' });
    await backdate(extra._id, { createdMinutesAgo: 300, resolvedAfterMinutes: 10 }); // met -> 2 of 3

    const res = await request(app).get('/api/stats/summary').set('Authorization', user.auth).expect(200);
    expect(res.body.data.sla.compliancePercent).toBe(66.7);
  });
});

describe('SLA stats with no resolved incidents', () => {
  it('returns null compliance instead of 0% or NaN', async () => {
    const { auth } = await createUser();
    await createIncident(auth);
    const res = await request(app).get('/api/stats/summary').set('Authorization', auth).expect(200);
    expect(res.body.data.sla).toMatchObject({ compliancePercent: null, resolvedTotal: 0, activeBreaches: 0 });
  });
});
