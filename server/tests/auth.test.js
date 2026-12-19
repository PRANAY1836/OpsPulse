import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { User } from '../src/models/User.js';
import { app, createUser } from './helpers.js';

describe('POST /api/auth/register', () => {
  it('creates a user, returns a token and never returns the password', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Ada', email: 'ADA@Example.com ', password: 'Password123!' })
      .expect(201);

    expect(res.body.data.token).toEqual(expect.any(String));
    expect(res.body.data.user).toMatchObject({ name: 'Ada', email: 'ada@example.com' });
    expect(res.body.data.user.password).toBeUndefined();

    // Stored hashed, not in plain text
    const stored = await User.findOne({ email: 'ada@example.com' }).select('+password');
    expect(stored.password).not.toBe('Password123!');
    expect(stored.password).toMatch(/^\$2[aby]\$/);
  });

  it('rejects a duplicate email with 409', async () => {
    await createUser({ email: 'dup@example.com' });
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Other', email: 'dup@example.com', password: 'Password123!' })
      .expect(409);
    expect(res.body.error.message).toMatch(/already exists/);
  });

  it('returns field-level validation errors', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'A', email: 'not-an-email', password: 'short' })
      .expect(400);

    const fields = res.body.error.details.map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'email', 'password']));
  });
});

describe('POST /api/auth/login', () => {
  it('logs in with correct credentials', async () => {
    await createUser({ email: 'login@example.com' });
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'login@example.com', password: 'Password123!' })
      .expect(200);
    expect(res.body.data.token).toEqual(expect.any(String));
    expect(res.body.data.user.password).toBeUndefined();
  });

  it('returns the same 401 for wrong password and unknown email', async () => {
    await createUser({ email: 'login@example.com' });
    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: 'login@example.com', password: 'WrongPass1!' })
      .expect(401);
    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'Password123!' })
      .expect(401);
    expect(wrongPassword.body.error.message).toBe(unknownEmail.body.error.message);
  });
});

describe('GET /api/auth/me', () => {
  it('returns the current user for a valid token', async () => {
    const { auth, user } = await createUser();
    const res = await request(app).get('/api/auth/me').set('Authorization', auth).expect(200);
    expect(res.body.data.user._id).toBe(user._id);
  });

  it('rejects missing and invalid tokens with 401', async () => {
    await request(app).get('/api/auth/me').expect(401);
    await request(app).get('/api/auth/me').set('Authorization', 'Bearer not.a.jwt').expect(401);
    await request(app).get('/api/auth/me').set('Authorization', 'Basic abc').expect(401);
  });

  it('rejects a token whose user was deleted', async () => {
    const { auth, user } = await createUser();
    await User.findByIdAndDelete(user._id);
    const res = await request(app).get('/api/auth/me').set('Authorization', auth).expect(401);
    expect(res.body.error.message).toBe('User no longer exists');
  });
});
