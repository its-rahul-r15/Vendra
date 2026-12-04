'use strict';

jest.mock('uuid', () => ({ v4: jest.fn(() => 'test-uuid') }));

const request = require('supertest');
const app = require('../../src/app');

describe('API Health and Core Route Integrations', () => {
  test('GET /api/v1/health returns status ok', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('status', 'ok');
    expect(res.body).toHaveProperty('timestamp');
  });

  test('GET /unknown-route returns 404', async () => {
    const res = await request(app).get('/api/v1/random-route-xyz');
    expect(res.status).toBe(404);
  });

  test('CORS preflight allows the vendor selection header', async () => {
    const res = await request(app)
      .options('/api/v1/vendors/my/products')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'GET')
      .set('Access-Control-Request-Headers', 'authorization,x-vendor-id');

    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-headers'].toLowerCase()).toContain('x-vendor-id');
  });
});
