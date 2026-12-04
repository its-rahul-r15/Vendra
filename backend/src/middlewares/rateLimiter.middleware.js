'use strict';

const rateLimit = require('express-rate-limit');
const ERROR_CODES = require('../common/constants/errorCodes');

// Simple in-memory rate limiter (no Redis dependency)
function createLimiter(options) {
  return rateLimit({
    windowMs: options.windowMs,
    max: options.max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        message: options.message || 'Too many requests. Please try again later.',
        code: ERROR_CODES.RATE_LIMIT_EXCEEDED,
      });
    },
    keyGenerator: options.keyGenerator,
    validate: false,
    skip: options.skip,
  });
}

const globalLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  message: 'Too many requests from this IP. Please try again in 15 minutes.',
});

const authLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: 'Too many authentication attempts. Please try again in 15 minutes.',
});

const paymentLimiter = createLimiter({
  windowMs: 10 * 60 * 1000,
  max: 10,
  message: 'Too many payment attempts. Please try again in 10 minutes.',
  keyGenerator: (req) => req.user?.id || req.ip,
});

const uploadLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: 'Too many file uploads. Please try again later.',
  keyGenerator: (req) => req.user?.id || req.ip,
});

module.exports = { globalLimiter, authLimiter, paymentLimiter, uploadLimiter };
