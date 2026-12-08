'use strict';

const fs = require('fs');
const path = require('path');

require('dotenv').config();

const REQUIRED_VARS = [
  'MONGODB_URI',
  'JWT_ACCESS_SECRET',
  'JWT_REFRESH_SECRET',
];

function validateEnv() {
  const missing = REQUIRED_VARS.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    console.error(
      `[Config] Missing required environment variables: ${missing.join(', ')}. ` +
        'Set them in Vercel Project Settings -> Environment Variables.'
    );
  }
}

validateEnv();

function tryReadServiceAccountFile(filePath) {
  try {
    const serviceAccount = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (serviceAccount.project_id && serviceAccount.private_key && serviceAccount.client_email) {
      return serviceAccount;
    }
    console.warn(`[Config] Firebase service-account file at ${filePath} is missing required fields.`);
    return null;
  } catch (err) {
    console.warn(`[Config] Unable to parse Firebase service-account file at ${filePath}: ${err.message}`);
    return null;
  }
}

function findRenderSecretServiceAccount() {
  const secretsDir = '/etc/secrets';
  if (!fs.existsSync(secretsDir)) return null;
  try {
    const files = fs.readdirSync(secretsDir).filter((f) => f.endsWith('.json'));
    for (const file of files) {
      const parsed = tryReadServiceAccountFile(path.join(secretsDir, file));
      if (parsed) return parsed;
    }
  } catch (err) {
    console.warn('[Config] Unable to scan /etc/secrets for Firebase JSON:', err.message);
  }
  return null;
}

function loadFirebaseServiceAccount() {
  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    try {
      const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON.trim().replace(/^['"]|['"]$/g, '');
      const parsed = JSON.parse(raw);
      if (parsed.project_id && parsed.private_key && parsed.client_email) {
        return parsed;
      }
    } catch (err) {
      console.warn('[Config] Invalid FIREBASE_SERVICE_ACCOUNT_JSON:', err.message);
    }
  }

  const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  if (serviceAccountPath) {
    const resolvedPath = path.isAbsolute(serviceAccountPath)
      ? serviceAccountPath
      : path.resolve(__dirname, '../..', serviceAccountPath);

    const renderSecretPath = path.join('/etc/secrets', path.basename(serviceAccountPath));
    const targetPath = fs.existsSync(resolvedPath)
      ? resolvedPath
      : fs.existsSync(renderSecretPath)
      ? renderSecretPath
      : null;

    if (targetPath) {
      return tryReadServiceAccountFile(targetPath);
    }

    console.warn(
      `[Config] Firebase service-account file not found at ${resolvedPath}; checking /etc/secrets and FIREBASE_* env vars.`
    );
  }

  return findRenderSecretServiceAccount();
}

const firebaseServiceAccount = loadFirebaseServiceAccount();
const nodeEnv = process.env.NODE_ENV || 'production';

const env = {
  node: {
    env: nodeEnv,
    port: parseInt(process.env.PORT || '3000', 10),
    isProduction: nodeEnv === 'production',
    isDevelopment: nodeEnv === 'development',
    isTest: nodeEnv === 'test',
  },
  db: {
    uri: process.env.MONGODB_URI || '',
  },
  r2: {
    accountId: process.env.R2_ACCOUNT_ID || '',
    accessKeyId: process.env.R2_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || '',
    bucket: process.env.R2_BUCKET_NAME || '',
    publicUrl: process.env.R2_PUBLIC_URL || '',
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || '',
    refreshSecret: process.env.JWT_REFRESH_SECRET || '',
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
  },
  cors: {
    allowedOrigins: (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
  },
  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID || '',
    keySecret: process.env.RAZORPAY_KEY_SECRET || '',
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  },
  firebase: {
    projectId: (firebaseServiceAccount
      ? firebaseServiceAccount.project_id
      : (process.env.FIREBASE_PROJECT_ID || '')
    ).trim().replace(/^["']|["']$/g, ''),
    privateKey: (firebaseServiceAccount
      ? firebaseServiceAccount.private_key
      : (process.env.FIREBASE_PRIVATE_KEY || '')
    ).trim().replace(/^["']|["']$/g, '').replace(/\\n/g, '\n'),
    clientEmail: (firebaseServiceAccount
      ? firebaseServiceAccount.client_email
      : (process.env.FIREBASE_CLIENT_EMAIL || '')
    ).trim().replace(/^["']|["']$/g, ''),
  },
  cookie: {
    sameSite: process.env.COOKIE_SAMESITE || '',
  },
  onesignal: {
    appId: process.env.ONESIGNAL_APP_ID || '06421e37-d6b3-4074-8b76-565e25449498',
    apiKey: process.env.ONESIGNAL_REST_API_KEY || '',
  },
};

if (nodeEnv !== 'test') {
  if (!env.firebase.projectId || !env.firebase.privateKey || !env.firebase.clientEmail) {
    console.warn(
      '[Config] Firebase Admin credentials missing! Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY (or FIREBASE_SERVICE_ACCOUNT_JSON, or upload the JSON to Render Secret Files).'
    );
  }
}

module.exports = env;
