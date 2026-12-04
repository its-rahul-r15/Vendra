'use strict';

const fs = require('fs');
const path = require('path');

require('dotenv').config();

const FIREBASE_ENV_VARS = [
  'FIREBASE_PROJECT_ID',
  'FIREBASE_PRIVATE_KEY',
  'FIREBASE_CLIENT_EMAIL',
];

const REQUIRED_VARS = [
  'NODE_ENV',
  'PORT',
  'MONGODB_URI',
  'JWT_ACCESS_SECRET',
  'JWT_REFRESH_SECRET',
  'JWT_ACCESS_EXPIRES_IN',
  'JWT_REFRESH_EXPIRES_IN',
  'ALLOWED_ORIGINS',
  'RAZORPAY_KEY_ID',
  'RAZORPAY_KEY_SECRET',
  'RAZORPAY_WEBHOOK_SECRET',
];

function validateEnv() {
  const missing = REQUIRED_VARS.filter((key) => !process.env[key]);
  if (!process.env.FIREBASE_SERVICE_ACCOUNT_PATH) {
    missing.push(...FIREBASE_ENV_VARS.filter((key) => !process.env[key]));
  }

  if (missing.length > 0) {
    throw new Error(
      `[Config] Missing required environment variables:\n  ${missing.join('\n  ')}\n` +
        'Check .env.example for the full list of required variables.'
    );
  }
}

if (process.env.NODE_ENV !== 'production') {
}

validateEnv();

function loadFirebaseServiceAccount() {
  const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  if (!serviceAccountPath) return null;

  const resolvedPath = path.isAbsolute(serviceAccountPath)
    ? serviceAccountPath
    : path.resolve(__dirname, '../..', serviceAccountPath);

  let serviceAccount;
  try {
    serviceAccount = JSON.parse(fs.readFileSync(resolvedPath, 'utf8'));
  } catch (err) {
    throw new Error(`[Config] Unable to load Firebase service-account file at ${resolvedPath}: ${err.message}`);
  }

  const missingFields = ['project_id', 'private_key', 'client_email'].filter((key) => !serviceAccount[key]);
  if (missingFields.length > 0) {
    throw new Error(`[Config] Firebase service-account file is missing required fields: ${missingFields.join(', ')}`);
  }

  return serviceAccount;
}

const firebaseServiceAccount = loadFirebaseServiceAccount();

const env = {
  node: {
    env: process.env.NODE_ENV,
    port: parseInt(process.env.PORT, 10),
    isProduction: process.env.NODE_ENV === 'production',
    isDevelopment: process.env.NODE_ENV === 'development',
    isTest: process.env.NODE_ENV === 'test',
  },
  db: {
    uri: process.env.MONGODB_URI,
  },
  r2: {
    accountId: process.env.R2_ACCOUNT_ID || '',
    accessKeyId: process.env.R2_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || '',
    bucket: process.env.R2_BUCKET_NAME || '',
    publicUrl: process.env.R2_PUBLIC_URL || '', // e.g. https://pub-xxx.r2.dev
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN,
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN,
  },
  cors: {
    allowedOrigins: process.env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()),
  },
  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID,
    keySecret: process.env.RAZORPAY_KEY_SECRET,
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET,
  },
  firebase: {
    projectId: firebaseServiceAccount ? firebaseServiceAccount.project_id : process.env.FIREBASE_PROJECT_ID,
    privateKey: firebaseServiceAccount
      ? firebaseServiceAccount.private_key
      : process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    clientEmail: firebaseServiceAccount ? firebaseServiceAccount.client_email : process.env.FIREBASE_CLIENT_EMAIL,
  },
  cookie: {
    sameSite: process.env.COOKIE_SAMESITE || '',
  },
  onesignal: {
    appId: process.env.ONESIGNAL_APP_ID || '06421e37-d6b3-4074-8b76-565e25449498',
    apiKey: process.env.ONESIGNAL_REST_API_KEY || '',
  },
};

module.exports = env;
