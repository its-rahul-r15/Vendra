'use strict';

const jwt = require('jsonwebtoken');
const { randomUUID } = require('crypto');
const User = require('../users/user.model');
const env = require('../../config/env');
const { hashToken } = require('../../common/utils/hashToken');
const { verifyFirebaseToken } = require('../../integrations/firebase.client');
const {
  AppError,
  UnauthorizedError,
  BusinessError,
} = require('../../common/errors');
const ERROR_CODES = require('../../common/constants/errorCodes');
const { ROLES } = require('../../common/constants/roles');
const logger = require('../../config/logger');

function signAccessToken(payload) {
  return jwt.sign(payload, env.jwt.accessSecret, {
    expiresIn: env.jwt.accessExpiresIn,
  });
}

function signRefreshToken(payload) {
  return jwt.sign(
    { ...payload, jti: randomUUID() },
    env.jwt.refreshSecret,
    { expiresIn: env.jwt.refreshExpiresIn }
  );
}

async function issueTokenPair(user, extra = {}) {
  const accessToken = signAccessToken({ id: user._id, role: user.role });
  const refreshToken = signRefreshToken({ id: user._id });

  user.refreshTokenHash = hashToken(refreshToken);
  await user.save();

  return {
    accessToken,
    refreshToken,
    ...extra,
    user: {
      _id: user._id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      avatar: user.avatar,
      role: user.role,
      addresses: user.addresses,
      isVerified: user.isVerified,
      restaurantId: user.restaurantId,
    },
  };
}

async function loginWithGoogle(payload = {}) {
  const { idToken } = payload;
  if (!idToken) {
    throw new UnauthorizedError('Google authentication token is required', ERROR_CODES.TOKEN_INVALID);
  }

  let decoded;
  try {
    decoded = await verifyFirebaseToken(idToken);
  } catch (error) {
    logger.warn('[Auth] Firebase Google token verification failed', { error: error.message });
    const msg = String(error?.message || '').toLowerCase();
    const code = String(error?.code || '');
    if (
      code.startsWith('app/') ||
      code === 'auth/internal-error' ||
      msg.includes('not configured') ||
      msg.includes('credential') ||
      msg.includes('pem') ||
      msg.includes('private key') ||
      msg.includes('decoder') ||
      msg.includes('access token') ||
      msg.includes('invalid_grant') ||
      msg.includes('project id') ||
      msg.includes('service account')
    ) {
      throw new AppError(
        'Server Google authentication is not configured properly',
        503,
        ERROR_CODES.INTERNAL_ERROR
      );
    }
    throw new UnauthorizedError('Invalid or expired Google authentication token', ERROR_CODES.TOKEN_INVALID);
  }

  if (decoded.firebase?.sign_in_provider !== 'google.com' || decoded.email_verified !== true) {
    throw new UnauthorizedError('A verified Google account is required to sign in', ERROR_CODES.TOKEN_INVALID);
  }

  const verifiedEmail = decoded.email ? String(decoded.email).trim().toLowerCase() : '';
  const verifiedName = decoded.name ? String(decoded.name).trim() : '';
  const verifiedAvatar = decoded.picture || decoded.firebase?.identities?.['google.com']?.photoURL;
  const verifiedGoogleId = decoded.firebase?.identities?.['google.com']?.[0] || decoded.uid;
  const verifiedFirebaseUid = decoded.uid;

  if (!verifiedEmail || !verifiedGoogleId) {
    throw new UnauthorizedError('Google account email could not be verified', ERROR_CODES.TOKEN_INVALID);
  }

  const queryOr = [{ googleId: verifiedGoogleId }, { email: verifiedEmail }];
  if (verifiedFirebaseUid) {
    queryOr.push({ firebaseUid: verifiedFirebaseUid });
  }

  let user = await User.findOne({ $or: queryOr });
  let isNewUser = false;

  if (!user) {
    isNewUser = true;
    user = await User.create({
      name: verifiedName || verifiedEmail.split('@')[0] || 'Vendra User',
      email: verifiedEmail,
      avatar: verifiedAvatar,
      googleId: verifiedGoogleId,
      firebaseUid: verifiedFirebaseUid,
      authProvider: 'google',
      isVerified: true,
      isActive: true,
      role: ROLES.CUSTOMER,
    });
    logger.info('[Auth] New customer created via Firebase Google login', { userId: String(user._id) });
  } else {
    if (!user.isActive) {
      throw new BusinessError('Account is deactivated. Please contact support.', ERROR_CODES.ACCOUNT_INACTIVE, 403);
    }

    let hasChanges = false;
    if (!user.googleId && verifiedGoogleId) {
      user.googleId = verifiedGoogleId;
      hasChanges = true;
    }
    if (!user.firebaseUid && verifiedFirebaseUid) {
      user.firebaseUid = verifiedFirebaseUid;
      hasChanges = true;
    }
    if (!user.avatar && verifiedAvatar) {
      user.avatar = verifiedAvatar;
      hasChanges = true;
    }
    if (!user.email && verifiedEmail) {
      user.email = verifiedEmail;
      hasChanges = true;
    }
    if ((!user.name || user.name === 'Vendra User') && verifiedName) {
      user.name = verifiedName;
      hasChanges = true;
    }
    if (!user.isVerified) {
      user.isVerified = true;
      hasChanges = true;
    }
    if (user.authProvider !== 'google') {
      user.authProvider = 'google';
      hasChanges = true;
    }
    if (hasChanges) {
      await user.save();
    }
  }

  return issueTokenPair(user, { isNewUser });
}

async function refreshAccessToken(incomingRefreshToken) {
  if (!incomingRefreshToken) {
    throw new UnauthorizedError('Refresh token missing', ERROR_CODES.UNAUTHORIZED);
  }

  let decoded;
  try {
    decoded = jwt.verify(incomingRefreshToken, env.jwt.refreshSecret);
  } catch (err) {
    const code = err.name === 'TokenExpiredError' ? ERROR_CODES.TOKEN_EXPIRED : ERROR_CODES.TOKEN_INVALID;
    throw new UnauthorizedError('Invalid or expired refresh token', code);
  }

  const user = await User.findById(decoded.id).select('+refreshTokenHash');
  if (!user) throw new UnauthorizedError('User not found', ERROR_CODES.TOKEN_INVALID);

  if (!user.isActive) {
    user.refreshTokenHash = null;
    await user.save();
    throw new BusinessError('Account is deactivated. Please contact support.', ERROR_CODES.ACCOUNT_INACTIVE, 403);
  }

  const incomingHash = hashToken(incomingRefreshToken);

  if (user.refreshTokenHash !== incomingHash) {
    user.refreshTokenHash = null;
    await user.save();
    throw new UnauthorizedError(
      'Refresh token reuse detected. Please log in again.',
      ERROR_CODES.REFRESH_TOKEN_REUSE
    );
  }

  return issueTokenPair(user);
}

async function logout(userId, incomingRefreshToken = null) {
  let targetUserId = userId;
  if (!targetUserId && incomingRefreshToken) {
    try {
      const decoded = jwt.verify(incomingRefreshToken, env.jwt.refreshSecret);
      targetUserId = decoded.id;
    } catch {
      // Ignore expired/invalid refresh token during logout
    }
  }

  if (targetUserId) {
    await User.findByIdAndUpdate(targetUserId, { refreshTokenHash: null });
  }
}

module.exports = {
  refreshAccessToken,
  logout,
  loginWithGoogle,
};
