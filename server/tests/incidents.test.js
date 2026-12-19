import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { Incident } from '../src/models/Incident.js';
import { app, createIncident, createUser } from './helpers.js';

let alice; // reporter
let bob; // another team member

beforeEach(async () => {
  alice = await createUser({ name: 'Alice' });
  bob = await createUser({ name: 'Bob' });
});

describe('authentication', () => {
  it('requires a token for every incident route', async () => {
    await request(app).get('/api/incidents').expect(401);
    await request(app).post('/api/incidents').send({}).expect(401);
  });
});

describe('POST /api/incidents', () => {
  it('creates an incident with status "open" and a "created" timeline entry', async () => {
    const incident = await createIncident(alice.auth, { service: '  Payments-API ' });

    expect(incident).toMatchObject({
      title: 'API latency spike',
      service: 'payments-api', // trimmed + lower-cased
      severity: 'SEV2',
      status: 'open',
      resolvedAt: null,
    });
    expect(incident.reportedBy.name).toBe('Alice');
    expect(incident.timeline).toHaveLength(1);
    expect(incident.timeline[0]).toMatchObject({ type: 'created' });
    expect(await Incident.countDocuments()).toBe(1);
  });

  it('accepts an assignee and populates it', async () => {
    const incident = await createIncident(alice.auth, { assignee: bob.user._id });
    expect(incident.assignee.name).toBe('Bob');
  });

  it('rejects an assignee that does not exist', async () => {
    const res = await request(app)
      .post('/api/incidents')
      .set('Authorization', alice.auth)
      .send({ title: 'Test', service: 'api', severity: 'SEV3', assignee: '64b7f0c2a1b2c3d4e5f60718' })
      .expect(400);
    expect(res.body.error.message).toBe('Assignee not found');
  });

  it('validates required fields and formats', async () => {
    const res = await request(app)
      .post('/api/incidents')
      .set('Authorization', alice.auth)
      .send({ title: 'x', service: 'bad service!', severity: 'SEV9' })
      .expect(400);

    const fields = res.body.error.details.map((d) => d.field).sort();
    expect(fields).toEqual(['service', 'severity', 'title']);
    expect(await Incident.countDocuments()).toBe(0);
  });

  it('returns 400 for malformed JSON', async () => {
    const res = await request(app)
      .post('/api/incidents')
      .set('Authorization', alice.auth)
      .set('Content-Type', 'application/json')
      .send('{"title": ')
      .expect(400);
    expect(res.body.error.message).toMatch(/Malformed JSON/);
  });
});

describe('GET /api/incidents', () => {
  beforeEach(async () => {
    await createIncident(alice.auth, { title: 'DB down', service: 'payments-api', severity: 'SEV1' });
    await createIncident(alice.auth, { title: 'Slow search', service: 'search', severity: 'SEV3' });
    await createIncident(alice.auth, {
      title: 'Login errors',
      service: 'auth-service',
      severity: 'SEV2',
      assignee: bob.user._id,
    });
  });

  const list = (query, auth = alice.auth) =>
    request(app).get('/api/incidents').query(query).set('Authorization', auth).expect(200);

  it('returns a paginated list without timelines', async () => {
    const res = await list({ limit: 2, page: 1 });
    expect(res.body.data).toHaveLength(2);
    expect(res.body.meta).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 });
    expect(res.body.data[0].timeline).toBeUndefined();

    const page2 = await list({ limit: 2, page: 2 });
    expect(page2.body.data).toHaveLength(1);
  });

  it('filters by severity, service and search text', async () => {
    expect((await list({ severity: 'SEV1' })).body.data.map((i) => i.title)).toEqual(['DB down']);
    expect((await list({ service: 'search' })).body.data.map((i) => i.title)).toEqual(['Slow search']);
    expect((await list({ q: 'LOGIN' })).body.data.map((i) => i.title)).toEqual(['Login errors']);
  });

  it('treats regex characters in search literally', async () => {
    expect((await list({ q: '.*' })).body.data).toHaveLength(0);
  });

  it('filters "assigned to me"', async () => {
    const res = await list({ assignedToMe: 'true' }, bob.auth);
    expect(res.body.data.map((i) => i.title)).toEqual(['Login errors']);
  });

  it('sorts by severity (SEV1 first)', async () => {
    const res = await list({ sort: 'severity' });
    expect(res.body.data.map((i) => i.severity)).toEqual(['SEV1', 'SEV2', 'SEV3']);
  });

  it('rejects invalid query values', async () => {
    await request(app).get('/api/incidents?status=broken').set('Authorization', alice.auth).expect(400);
    await request(app).get('/api/incidents?limit=500').set('Authorization', alice.auth).expect(400);
  });
});

describe('GET /api/incidents/:id', () => {
  it('returns the incident with its timeline', async () => {
    const created = await createIncident(alice.auth);
    const res = await request(app)
      .get(`/api/incidents/${created._id}`)
      .set('Authorization', bob.auth)
      .expect(200);
    expect(res.body.data.timeline[0].author.name).toBe('Alice');
  });

  it('returns 400 for a malformed id and 404 for an unknown id', async () => {
    await request(app).get('/api/incidents/123').set('Authorization', alice.auth).expect(400);
    await request(app)
      .get('/api/incidents/64b7f0c2a1b2c3d4e5f60718')
      .set('Authorization', alice.auth)
      .expect(404);
  });
});

describe('PATCH /api/incidents/:id', () => {
  it('updates fields and logs what changed', async () => {
    const created = await createIncident(alice.auth);
    const res = await request(app)
      .patch(`/api/incidents/${created._id}`)
      .set('Authorization', bob.auth)
      .send({ severity: 'SEV1', title: 'API latency spike' }) // title unchanged
      .expect(200);

    expect(res.body.data.severity).toBe('SEV1');
    const last = res.body.data.timeline.at(-1);
    expect(last.type).toBe('updated');
    expect(last.message).toBe('Updated severity SEV2 → SEV1');
  });

  it('does not add a timeline entry when nothing changed', async () => {
    const created = await createIncident(alice.auth);
    const res = await request(app)
      .patch(`/api/incidents/${created._id}`)
      .set('Authorization', alice.auth)
      .send({ severity: 'SEV2' })
      .expect(200);
    expect(res.body.data.timeline).toHaveLength(1);
  });

  it('can unassign with null', async () => {
    const created = await createIncident(alice.auth, { assignee: bob.user._id });
    const res = await request(app)
      .patch(`/api/incidents/${created._id}`)
      .set('Authorization', alice.auth)
      .send({ assignee: null })
      .expect(200);
    expect(res.body.data.assignee).toBeNull();
  });

  it('rejects an empty update', async () => {
    const created = await createIncident(alice.auth);
    const res = await request(app)
      .patch(`/api/incidents/${created._id}`)
      .set('Authorization', alice.auth)
      .send({})
      .expect(400);
    expect(res.body.error.details[0].message).toBe('Provide at least one field to update');
  });
});

describe('PATCH /api/incidents/:id/status', () => {
  const setStatus = (id, body, auth = alice.auth) =>
    request(app).patch(`/api/incidents/${id}/status`).set('Authorization', auth).send(body);

  it('follows the lifecycle and records each change', async () => {
    const { _id } = await createIncident(alice.auth);

    await setStatus(_id, { status: 'investigating', note: 'Checking logs' }).expect(200);
    await setStatus(_id, { status: 'monitoring' }).expect(200);
    const res = await setStatus(_id, { status: 'resolved' }).expect(200);

    expect(res.body.data.status).toBe('resolved');
    expect(res.body.data.resolvedAt).not.toBeNull();
    const changes = res.body.data.timeline.filter((t) => t.type === 'status_change');
    expect(changes.map((t) => `${t.from}->${t.to}`)).toEqual([
      'open->investigating',
      'investigating->monitoring',
      'monitoring->resolved',
    ]);
    expect(changes[0].message).toBe('Checking logs');
  });

  it('blocks transitions that skip steps (409)', async () => {
    const { _id } = await createIncident(alice.auth);
    const res = await setStatus(_id, { status: 'monitoring' }).expect(409);
    expect(res.body.error.details[0].message).toMatch(/investigating, resolved/);
  });

  it('rejects setting the same status (400)', async () => {
    const { _id } = await createIncident(alice.auth);
    await setStatus(_id, { status: 'open' }).expect(400);
  });

  it('re-opening a resolved incident clears resolvedAt', async () => {
    const { _id } = await createIncident(alice.auth);
    await setStatus(_id, { status: 'resolved' }).expect(200);
    const res = await setStatus(_id, { status: 'investigating' }).expect(200);
    expect(res.body.data.resolvedAt).toBeNull();
  });
});

describe('POST /api/incidents/:id/notes', () => {
  it('adds a note by the current user', async () => {
    const { _id } = await createIncident(alice.auth);
    const res = await request(app)
      .post(`/api/incidents/${_id}/notes`)
      .set('Authorization', bob.auth)
      .send({ message: '  Rolled back to v1.4.2  ' })
      .expect(201);
    const note = res.body.data.timeline.at(-1);
    expect(note).toMatchObject({ type: 'note', message: 'Rolled back to v1.4.2' });
    expect(note.author.name).toBe('Bob');
  });

  it('rejects an empty note', async () => {
    const { _id } = await createIncident(alice.auth);
    await request(app)
      .post(`/api/incidents/${_id}/notes`)
      .set('Authorization', alice.auth)
      .send({ message: '   ' })
      .expect(400);
  });
});

describe('DELETE /api/incidents/:id', () => {
  it('only lets the reporter delete', async () => {
    const { _id } = await createIncident(alice.auth);

    await request(app).delete(`/api/incidents/${_id}`).set('Authorization', bob.auth).expect(403);
    expect(await Incident.countDocuments()).toBe(1);

    await request(app).delete(`/api/incidents/${_id}`).set('Authorization', alice.auth).expect(204);
    expect(await Incident.countDocuments()).toBe(0);

    await request(app).delete(`/api/incidents/${_id}`).set('Authorization', alice.auth).expect(404);
  });
});

describe('GET /api/incidents/export', () => {
  const exportCsv = (query = {}) =>
    request(app).get('/api/incidents/export').query(query).set('Authorization', alice.auth).expect(200);

  it('rejects unauthenticated requests with 401', async () => {
    await request(app).get('/api/incidents/export').expect(401);
  });

  it('respects the severity and service filters', async () => {
    const match = await createIncident(alice.auth, { service: 'payments-api', severity: 'SEV1' });
    await createIncident(alice.auth, { service: 'payments-api', severity: 'SEV3' }); // wrong severity
    await createIncident(alice.auth, { service: 'search', severity: 'SEV1' }); // wrong service

    const res = await exportCsv({ severity: 'SEV1', service: 'payments-api' });

    const rows = res.text.split('\r\n').slice(1); // drop the header
    expect(rows.map((row) => row.split(',')[0])).toEqual([match._id]);
  });

  it('quotes titles containing commas and double quotes', async () => {
    await createIncident(alice.auth, { title: 'Error "500" on login, checkout' });

    const res = await exportCsv();

    expect(res.text).toContain(',"Error ""500"" on login, checkout",payments-api,');
  });

  it('neutralizes titles that start with "=" so they are not run as formulas', async () => {
    await createIncident(alice.auth, { title: '=1+1' });

    const res = await exportCsv();

    expect(res.text).toContain(",'=1+1,payments-api,");
  });
});

describe('root cause / post-mortem', () => {
  const resolve = (id, body, auth = alice.auth) =>
    request(app).patch(`/api/incidents/${id}/status`).set('Authorization', auth).send({ status: 'resolved', ...body });

  it('is saved when resolving and returned on the detail endpoint', async () => {
    const { _id } = await createIncident(alice.auth);
    await resolve(_id, { rootCause: '  Expired TLS certificate on the edge proxy  ', note: 'Renewed cert' }).expect(200);

    const res = await request(app).get(`/api/incidents/${_id}`).set('Authorization', bob.auth).expect(200);
    expect(res.body.data.rootCause).toBe('Expired TLS certificate on the edge proxy');
    expect(res.body.data.timeline.at(-1)).toMatchObject({ type: 'status_change', to: 'resolved', message: 'Renewed cert' });
    expect((await Incident.findById(_id)).rootCause).toBe('Expired TLS certificate on the edge proxy');
  });

  it('defaults to an empty string', async () => {
    const incident = await createIncident(alice.auth);
    expect(incident.rootCause).toBe('');
  });

  it('can only be sent with status "resolved"', async () => {
    const { _id } = await createIncident(alice.auth);
    const res = await request(app)
      .patch(`/api/incidents/${_id}/status`)
      .set('Authorization', alice.auth)
      .send({ status: 'investigating', rootCause: 'Too early to know' })
      .expect(400);
    expect(res.body.error.details).toEqual([
      { field: 'rootCause', message: 'Root cause can only be recorded when resolving an incident' },
    ]);
  });

  it('rejects a root cause over 1000 characters', async () => {
    const { _id } = await createIncident(alice.auth);
    await resolve(_id, { rootCause: 'x'.repeat(1001) }).expect(400);
    expect((await Incident.findById(_id)).status).toBe('open');
  });

  it('can be edited later with PATCH /api/incidents/:id and is logged in the timeline', async () => {
    const { _id } = await createIncident(alice.auth);
    await resolve(_id, { rootCause: 'Bad deploy' }).expect(200);

    const res = await request(app)
      .patch(`/api/incidents/${_id}`)
      .set('Authorization', bob.auth)
      .send({ rootCause: 'Bad deploy: missing DB migration in v1.8' })
      .expect(200);

    expect(res.body.data.rootCause).toBe('Bad deploy: missing DB migration in v1.8');
    expect(res.body.data.timeline.at(-1)).toMatchObject({ type: 'updated', message: 'Updated root cause' });
  });

  it('is exported as a CSV column with quoting and formula-injection escaping', async () => {
    const quoted = await createIncident(alice.auth, { title: 'Quoted' });
    const formula = await createIncident(alice.auth, { title: 'Formula' });
    await resolve(quoted._id, { rootCause: 'Pool size 50, not "200"' }).expect(200);
    await resolve(formula._id, { rootCause: '=HYPERLINK("http://evil")' }).expect(200);

    const res = await request(app).get('/api/incidents/export').set('Authorization', alice.auth).expect(200);
    const [header, ...rows] = res.text.split('\r\n');

    expect(header.split(',').slice(-2)).toEqual(['slaStatus', 'rootCause']);
    expect(rows.find((r) => r.includes(',Quoted,'))).toMatch(/,met,"Pool size 50, not ""200"""$/);
    expect(rows.find((r) => r.includes(',Formula,'))).toMatch(/,met,"'=HYPERLINK\(""http:\/\/evil""\)"$/);
  });
});
