'use strict';

const app = require('../src/app');
const db = require('../src/config/db');
const mongoose = require('mongoose');

module.exports = async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      await db.connect();
    }
    return app(req, res);
  } catch (err) {
    console.error('[Vercel Serverless] Invocation error:', err.message);
    if (!res.headersSent) {
      return res.status(500).json({
        success: false,
        message: 'Server initialization failed',
        error: process.env.NODE_ENV === 'production' ? undefined : err.message,
      });
    }
  }
};
