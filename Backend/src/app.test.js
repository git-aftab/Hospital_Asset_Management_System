import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from './app.js';

describe('foundation API', () => {
  it('serves liveness health', async () => {
    const response = await request(app).get('/health');
    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('ok');
  });

  it('returns a consistent not found response', async () => {
    const response = await request(app).get('/v1/missing');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });
});
