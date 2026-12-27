import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { app } from '../src/app.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { validate } from '../src/middleware/validate.js';

describe('core middleware', () => {
  it('returns 200 and helmet headers on /api/health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('returns 404 error shape for unknown routes', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('returns 400 on invalid JSON body', async () => {
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{bad json');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('returns 403 for disallowed CORS origin', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CORS_NOT_ALLOWED');
  });

  it('returns 400 when Zod validation fails', async () => {
    const testApp = express();
    testApp.use(express.json());
    testApp.post(
      '/echo',
      validate({ body: z.object({ name: z.string().min(2) }) }),
      (req, res) => res.json(req.body),
    );
    testApp.use(errorHandler);

    const bad = await request(testApp).post('/echo').send({ name: 'a' });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('VALIDATION_ERROR');

    const good = await request(testApp).post('/echo').send({ name: 'Asha' });
    expect(good.status).toBe(200);
    expect(good.body).toEqual({ name: 'Asha' });
  });
});
