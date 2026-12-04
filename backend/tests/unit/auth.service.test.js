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

jest.mock('../../src/integrations/firebase.client', () => ({
  verifyFirebaseToken: jest.fn(),
}));

jest.mock('../../src/modules/users/user.model', () => ({
  findOne: jest.fn(),
  create: jest.fn(),
  findById: jest.fn(),
  findByIdAndUpdate: jest.fn(),
}));

const { verifyFirebaseToken } = require('../../src/integrations/firebase.client');
const User = require('../../src/modules/users/user.model');
const authService = require('../../src/modules/auth/auth.service');
const { UnauthorizedError, BusinessError } = require('../../src/common/errors');

describe('Auth Service — Firebase Google-Only Login', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('creates a new customer user on first verified Google sign-in and ignores client role', async () => {
    verifyFirebaseToken.mockResolvedValue({
      uid: 'fb_uid_1',
      email: 'NewUser@Gmail.com',
      email_verified: true,
      name: 'New User',
      picture: 'https://example.com/pic.png',
      firebase: {
        sign_in_provider: 'google.com',
        identities: { 'google.com': ['g_123'] },
      },
    });
    User.findOne.mockResolvedValue(null);

    const createdDoc = {
      _id: '507f1f77bcf86cd799439011',
      name: 'New User',
      email: 'newuser@gmail.com',
      role: 'customer',
      isVerified: true,
      addresses: [],
      save: jest.fn().mockResolvedValue(true),
    };
    User.create.mockResolvedValue(createdDoc);

    const res = await authService.loginWithGoogle({ idToken: 'valid.firebase.token.value', role: 'super_admin' });

    expect(User.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'newuser@gmail.com',
        googleId: 'g_123',
        firebaseUid: 'fb_uid_1',
        role: 'customer',
        isVerified: true,
        isActive: true,
      })
    );
    expect(res.isNewUser).toBe(true);
    expect(res.user.role).toBe('customer');
    expect(res.accessToken).toBeTruthy();
  });

  test('links existing user by verified email without creating duplicate or downgrading seller role', async () => {
    verifyFirebaseToken.mockResolvedValue({
      uid: 'fb_uid_2',
      email: 'seller@example.com',
      email_verified: true,
      name: 'Seller Name',
      firebase: {
        sign_in_provider: 'google.com',
        identities: { 'google.com': ['g_seller'] },
      },
    });

    const existingUser = {
      _id: '507f1f77bcf86cd799439012',
      name: 'Seller Name',
      email: 'seller@example.com',
      role: 'merchant_owner',
      isActive: true,
      isVerified: false,
      authProvider: 'email',
      addresses: [],
      save: jest.fn().mockResolvedValue(true),
    };
    User.findOne.mockResolvedValue(existingUser);

    const res = await authService.loginWithGoogle({ idToken: 'valid.firebase.token.value' });

    expect(User.create).not.toHaveBeenCalled();
    expect(existingUser.googleId).toBe('g_seller');
    expect(existingUser.firebaseUid).toBe('fb_uid_2');
    expect(existingUser.role).toBe('merchant_owner');
    expect(res.isNewUser).toBe(false);
    expect(res.user.role).toBe('merchant_owner');
  });

  test('rejects unverified Google email', async () => {
    verifyFirebaseToken.mockResolvedValue({
      uid: 'fb_uid_3',
      email: 'unverified@gmail.com',
      email_verified: false,
      firebase: { sign_in_provider: 'google.com' },
    });

    await expect(authService.loginWithGoogle({ idToken: 'token' })).rejects.toThrow(UnauthorizedError);
  });

  test('rejects non-google Firebase provider (e.g. password/phone)', async () => {
    verifyFirebaseToken.mockResolvedValue({
      uid: 'fb_uid_4',
      email: 'user@gmail.com',
      email_verified: true,
      firebase: { sign_in_provider: 'password' },
    });

    await expect(authService.loginWithGoogle({ idToken: 'token' })).rejects.toThrow(UnauthorizedError);
  });

  test('rejects disabled/blocked accounts', async () => {
    verifyFirebaseToken.mockResolvedValue({
      uid: 'fb_uid_5',
      email: 'blocked@gmail.com',
      email_verified: true,
      firebase: {
        sign_in_provider: 'google.com',
        identities: { 'google.com': ['g_blocked'] },
      },
    });
    User.findOne.mockResolvedValue({
      _id: '507f1f77bcf86cd799439015',
      email: 'blocked@gmail.com',
      role: 'customer',
      isActive: false,
    });

    await expect(authService.loginWithGoogle({ idToken: 'token' })).rejects.toThrow(BusinessError);
  });
});
