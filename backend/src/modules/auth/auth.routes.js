'use strict';

const { Router } = require('express');
const controller = require('./auth.controller');
const { validate } = require('../../middlewares/validate.middleware');
const { authLimiter } = require('../../middlewares/rateLimiter.middleware');
const { optionalAuthenticate } = require('../../middlewares/auth.middleware');
const {
  googleAuthSchema,
  refreshTokenSchema,
} = require('./auth.validation');

const router = Router();

router.post('/google', authLimiter, validate(googleAuthSchema), controller.loginWithGoogle);
router.post('/firebase-login', authLimiter, validate(googleAuthSchema), controller.loginWithGoogle);

router.post('/refresh', authLimiter, validate(refreshTokenSchema), controller.refresh);

router.post('/logout', optionalAuthenticate, controller.logout);

module.exports = router;
