'use strict';

const authService = require('./auth.service');
const { success } = require('../../common/response/apiResponse');
const env = require('../../config/env');

function getRefreshCookieOptions() {
  const isProd = env.node.isProduction;
  const sameSite = env.cookie?.sameSite || (isProd ? 'none' : 'lax');
  return {
    httpOnly: true,
    secure: sameSite === 'none' ? true : isProd,
    sameSite,
    maxAge: 30 * 24 * 60 * 60 * 1000,
    path: '/api/v1/auth',
  };
}

async function refresh(req, res) {
  const incomingToken = req.cookies?.refreshToken || req.body?.refreshToken;
  const { accessToken, refreshToken } = await authService.refreshAccessToken(incomingToken);

  res.cookie('refreshToken', refreshToken, getRefreshCookieOptions());
  success(res, { accessToken, refreshToken }, 'Token refreshed');
}

async function logout(req, res) {
  const incomingToken = req.cookies?.refreshToken || req.body?.refreshToken;
  try {
    await authService.logout(req.user?.id, incomingToken);
  } catch {
    // Non-blocking logout cleanup
  }

  const cookieOpts = getRefreshCookieOptions();
  res.clearCookie('refreshToken', {
    httpOnly: cookieOpts.httpOnly,
    secure: cookieOpts.secure,
    sameSite: cookieOpts.sameSite,
    path: cookieOpts.path,
  });
  success(res, null, 'Logged out successfully');
}

async function loginWithGoogle(req, res) {
  const { accessToken, refreshToken, user, isNewUser } = await authService.loginWithGoogle(req.body);

  res.cookie('refreshToken', refreshToken, getRefreshCookieOptions());
  success(res, { accessToken, refreshToken, user, isNewUser }, 'Google login successful');
}

module.exports = { refresh, logout, loginWithGoogle };
