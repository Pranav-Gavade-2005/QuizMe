import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { requireAuth } from '../src/middleware/auth.js';
import { errorHandler } from '../src/middleware/errorHandler.js';

describe('guest auth', () => {
  it('issues a guest token and protects routes requiring auth', async () => {
    const sessionRes = await request(app).post('/api/session');
    expect(sessionRes.status).toBe(201);
    expect(sessionRes.body.userId).toBeTruthy();
    expect(sessionRes.body.token).toBeTruthy();

    const testApp = express();
    testApp.get('/me', requireAuth, (req, res) => res.json({ userId: req.userId }));
    testApp.use(errorHandler);

    const missing = await request(testApp).get('/me');
    expect(missing.status).toBe(401);

    const bad = await request(testApp).get('/me').set('Authorization', 'Bearer nope');
    expect(bad.status).toBe(401);

    const ok = await request(testApp)
      .get('/me')
      .set('Authorization', `Bearer ${sessionRes.body.token}`);
    expect(ok.status).toBe(200);
    expect(ok.body.userId).toBe(sessionRes.body.userId);
  });
});
