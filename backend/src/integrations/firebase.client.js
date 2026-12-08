'use strict';

const { cert, initializeApp } = require('firebase-admin/app');
const env = require('../config/env');
const logger = require('../config/logger');

let firebaseApp = null;

function getFirebaseApp() {
  if (!firebaseApp) {
    if (!env.firebase.projectId || !env.firebase.privateKey || !env.firebase.clientEmail) {
      throw new Error('Firebase Admin credentials are not configured on the server');
    }
    firebaseApp = initializeApp({
      credential: cert({
        projectId: env.firebase.projectId,
        privateKey: env.firebase.privateKey,
        clientEmail: env.firebase.clientEmail,
      }),
    });
    logger.info('[Firebase] Admin SDK initialised');
  }
  return firebaseApp;
}

async function sendPushNotification(fcmToken, { title, body, data = {} }) {
  const { getMessaging } = require('firebase-admin/messaging');
  const app = getFirebaseApp();

  const message = {
    token: fcmToken,
    notification: { title, body },
    data: Object.fromEntries(
      Object.entries(data).map(([k, v]) => [k, String(v)])
    ),
    android: { priority: 'high' },
    apns: { payload: { aps: { sound: 'default', badge: 1 } } },
  };

  try {
    const messageId = await getMessaging(app).send(message);
    logger.debug('[Firebase] Push notification sent', { messageId });
    return messageId;
  } catch (err) {
    logger.error('[Firebase] Failed to send push notification', { error: err.message, fcmToken });
    throw err;
  }
}

async function sendMulticastNotification(fcmTokens, { title, body, data = {} }) {
  if (!fcmTokens.length) return;

  const { getMessaging } = require('firebase-admin/messaging');
  const app = getFirebaseApp();

  const message = {
    tokens: fcmTokens,
    notification: { title, body },
    data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)])),
    android: { priority: 'high' },
  };

  try {
    const response = await getMessaging(app).sendEachForMulticast(message);
    logger.debug('[Firebase] Multicast sent', {
      successCount: response.successCount,
      failureCount: response.failureCount,
    });
    return response;
  } catch (err) {
    logger.error('[Firebase] Multicast failed', { error: err.message });
    throw err;
  }
}

async function verifyFirebaseToken(idToken) {
  const app = getFirebaseApp();
  try {
    const { getAuth } = require('firebase-admin/auth');
    // Verify signature, expiration, and revocation status against Firebase
    const decodedToken = await getAuth(app).verifyIdToken(idToken, true);
    const expectedIssuer = `https://securetoken.google.com/${env.firebase.projectId}`;

    if (decodedToken.aud !== env.firebase.projectId || decodedToken.iss !== expectedIssuer) {
      throw new Error('Firebase token audience or issuer mismatch');
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (!decodedToken.exp || decodedToken.exp <= nowSec) {
      throw new Error('Firebase token has expired');
    }

    return decodedToken;
  } catch (err) {
    logger.warn('[Firebase] ID Token verification failed', { error: err.message });
    throw err;
  }
}

module.exports = {
  sendPushNotification,
  sendMulticastNotification,
  verifyFirebaseToken,
};
