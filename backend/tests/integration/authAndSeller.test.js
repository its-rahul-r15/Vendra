'use strict';

process.env.NODE_ENV = 'test';
process.env.PORT = process.env.PORT || '3000';
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/ftafat_test';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test-access-secret-key-at-least-32-chars';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-key-at-least-32-chars';
process.env.JWT_ACCESS_EXPIRES_IN = '15m';
process.env.JWT_REFRESH_EXPIRES_IN = '30d';
process.env.ALLOWED_ORIGINS = 'http://localhost:5173';
process.env.RAZORPAY_KEY_ID = 'rzp_test_123';
process.env.RAZORPAY_KEY_SECRET = 'secret_123';
process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_123';
process.env.FIREBASE_PROJECT_ID = 'ftafat-test';
process.env.FIREBASE_SERVICE_ACCOUNT_PATH = 'tests/fixtures/firebase-service-account.json';
process.env.FIREBASE_PRIVATE_KEY = 'test-key';
process.env.FIREBASE_CLIENT_EMAIL = 'test@ftafat-test.iam.gserviceaccount.com';

jest.mock('uuid', () => ({ v4: jest.fn(() => 'test-uuid') }));

const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../../src/app');

describe('Google-Only Auth & Seller Security Integration Checks', () => {
  test('legacy auth endpoints (login, register, otp) are completely removed (404)', async () => {
    const [loginRes, regRes, otpSendRes, otpVerifyRes] = await Promise.all([
      request(app).post('/api/v1/auth/login').send({ email: 'a@b.com', password: 'secret' }),
      request(app).post('/api/v1/auth/register').send({ name: 'X', phone: '9876543210', role: 'restaurant_owner' }),
      request(app).post('/api/v1/auth/otp/send').send({ phone: '9876543210' }),
      request(app).post('/api/v1/auth/otp/verify').send({ phone: '9876543210', otp: '123456' }),
    ]);

    expect(loginRes.status).toBe(404);
    expect(regRes.status).toBe(404);
    expect(otpSendRes.status).toBe(404);
    expect(otpVerifyRes.status).toBe(404);
  });

  test('POST /api/v1/auth/google validates idToken format', async () => {
    const res = await request(app).post('/api/v1/auth/google').send({ idToken: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  test('seller dashboard endpoints require authentication (401)', async () => {
    const [prodRes, ordRes, earnRes] = await Promise.all([
      request(app).get('/api/v1/vendors/my/products'),
      request(app).get('/api/v1/vendors/my/orders'),
      request(app).get('/api/v1/vendors/my/earnings'),
    ]);

    expect(prodRes.status).toBe(401);
    expect(ordRes.status).toBe(401);
    expect(earnRes.status).toBe(401);
  });

  test('customer JWT cannot access seller dashboard settings (403)', async () => {
    const customerToken = jwt.sign(
      { id: '507f1f77bcf86cd799439099', role: 'customer' },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: '5m' }
    );

    const res = await request(app)
      .patch('/api/v1/vendors/my/settings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ name: 'Hacked Store' });

    expect(res.status).toBe(403);
  });
});
