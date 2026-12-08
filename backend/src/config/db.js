'use strict';

const dns = require('dns');
const mongoose = require('mongoose');
const env = require('./env');
const logger = require('./logger');

// Local dev ISP DNS workaround (skip on Vercel serverless where native DNS handles SRV)
if (!process.env.VERCEL) {
  try {
    dns.setServers(['8.8.8.8', '1.1.1.1', '8.8.4.4']);
  } catch {
    // safe fallback
  }
}

const MONGOOSE_OPTIONS = {
  serverSelectionTimeoutMS: 10000,
  socketTimeoutMS: 45000,
  autoIndex: true,
};

let connectPromise = null;

async function connect() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!env.db.uri) {
    throw new Error('MONGODB_URI is not configured');
  }
  if (connectPromise) return connectPromise;

  connectPromise = mongoose
    .connect(env.db.uri, MONGOOSE_OPTIONS)
    .then((conn) => {
      logger.info('[DB] MongoDB connected', { uri: redactUri(env.db.uri) });
      return conn;
    })
    .catch((err) => {
      connectPromise = null;
      logger.error('[DB] Initial connection failed', { error: err.message });
      throw err;
    });

  return connectPromise;
}

async function disconnect() {
  connectPromise = null;
  await mongoose.disconnect();
  logger.info('[DB] MongoDB disconnected');
}

mongoose.connection.on('disconnected', () => {
  connectPromise = null;
  logger.warn('[DB] MongoDB disconnected — attempting to reconnect...');
});

mongoose.connection.on('reconnected', () => {
  logger.info('[DB] MongoDB reconnected');
});

mongoose.connection.on('error', (err) => {
  logger.error('[DB] MongoDB connection error', { error: err.message });
});

function redactUri(uri) {
  return String(uri || '').replace(/:\/\/[^@]+@/, '://***@');
}

module.exports = { connect, disconnect };
