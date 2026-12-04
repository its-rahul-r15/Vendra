'use strict';

const { z } = require('zod');

const googleAuthSchema = z.object({
  idToken: z
    .string({ required_error: 'Firebase Google ID token is required' })
    .trim()
    .min(20, 'Invalid Firebase ID token')
    .max(4096, 'Invalid Firebase ID token'),
});

const refreshTokenSchema = z.object({
  refreshToken: z.string().trim().min(1).optional(),
});

module.exports = {
  googleAuthSchema,
  refreshTokenSchema,
};
