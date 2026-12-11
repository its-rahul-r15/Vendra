'use strict';

const { Router } = require('express');
const express = require('express');
const controller = require('./payment.controller');
const { authenticate } = require('../../middlewares/auth.middleware');
const { paymentLimiter } = require('../../middlewares/rateLimiter.middleware');

const router = Router();

router.post(
  '/webhook',
  (req, res, next) => {
    // Support standalone mounting without global app.js express.json({ verify })
    if (req.rawBody !== undefined) return next();
    express.raw({ type: 'application/json' })(req, res, (err) => {
      if (err) return next(err);
      if (Buffer.isBuffer(req.body)) {
        req.rawBody = req.body.toString('utf8');
        try {
          req.body = JSON.parse(req.rawBody || '{}');
        } catch {
          return res.status(400).json({ success: false, message: 'Invalid JSON webhook payload' });
        }
      }
      return next();
    });
  },
  controller.handleWebhook
);

router.use(authenticate);
router.post('/confirm', paymentLimiter, controller.confirmPayment);
router.get('/order/:orderId', controller.getPaymentForOrder);

module.exports = router;
