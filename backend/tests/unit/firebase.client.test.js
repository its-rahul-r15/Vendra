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

jest.mock('firebase-admin/app', () => ({
  cert: jest.fn(() => 'test-credential'),
  initializeApp: jest.fn(() => 'test-app'),
}));

jest.mock('firebase-admin/auth', () => ({
  getAuth: jest.fn(() => ({
    verifyIdToken: jest.fn().mockResolvedValue({
      aud: 'ftafat-test',
      iss: 'https://securetoken.google.com/ftafat-test',
      exp: Math.floor(Date.now() / 1000) + 60,
    }),
  })),
}));

jest.mock('firebase-admin/messaging', () => ({
  getMessaging: jest.fn(),
}));

jest.mock('../../src/config/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  debug: jest.fn(),
}));

const { initializeApp, cert } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const firebaseClient = require('../../src/integrations/firebase.client');

describe('Firebase Admin client', () => {
  test('initializes with v14 modular APIs and verifies Firebase ID tokens', async () => {
    await expect(firebaseClient.verifyFirebaseToken('valid-token')).resolves.toMatchObject({
      aud: 'ftafat-test',
      iss: 'https://securetoken.google.com/ftafat-test',
    });

    expect(cert).toHaveBeenCalledWith({
      projectId: 'ftafat-test',
      privateKey: 'test-key',
      clientEmail: 'test@ftafat-test.iam.gserviceaccount.com',
    });
    expect(initializeApp).toHaveBeenCalledWith({ credential: 'test-credential' });
    expect(getAuth).toHaveBeenCalledWith('test-app');
    expect(getAuth.mock.results[0].value.verifyIdToken).toHaveBeenCalledWith('valid-token', true);
  });
});
