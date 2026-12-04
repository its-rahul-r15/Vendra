'use strict';

const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const env = require('../config/env');
const { UnauthorizedError, BusinessError } = require('../common/errors');
const ERROR_CODES = require('../common/constants/errorCodes');

async function authenticate(req, _res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new UnauthorizedError('No token provided', ERROR_CODES.UNAUTHORIZED);
  }

  const token = authHeader.split(' ')[1];

  let decoded;
  try {
    decoded = jwt.verify(token, env.jwt.accessSecret);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new UnauthorizedError('Token has expired', ERROR_CODES.TOKEN_EXPIRED);
    }
    throw new UnauthorizedError('Invalid token', ERROR_CODES.TOKEN_INVALID);
  }

  // When MongoDB is connected, verify account is still active and sync latest role
  if (mongoose.connection.readyState === 1 && mongoose.isValidObjectId(decoded.id)) {
    const User = require('../modules/users/user.model');
    const user = await User.findById(decoded.id).select('isActive role restaurantId').lean();
    if (!user) {
      throw new UnauthorizedError('Account no longer exists', ERROR_CODES.TOKEN_INVALID);
    }
    if (user.isActive === false) {
      throw new BusinessError('Account is deactivated. Please contact support.', ERROR_CODES.ACCOUNT_INACTIVE, 403);
    }
    req.user = {
      ...decoded,
      id: String(user._id),
      role: user.role,
      restaurantId: user.restaurantId ? String(user.restaurantId) : decoded.restaurantId,
    };
  } else {
    req.user = decoded;
  }

  next();
}

function optionalAuthenticate(req, _res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, env.jwt.accessSecret);
    req.user = decoded;
  } catch (_err) {
  }

  next();
}

module.exports = { authenticate, optionalAuthenticate };
