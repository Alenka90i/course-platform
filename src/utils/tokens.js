const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const { ApiError } = require('./ApiError');

function signAccessToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role, email: user.email },
    config.jwt.accessSecret,
    { expiresIn: config.jwt.accessTtl, issuer: 'course-platform' }
  );
}

function signRefreshToken(user, tokenId) {
  return jwt.sign(
    { sub: user.id, jti: tokenId },
    config.jwt.refreshSecret,
    { expiresIn: config.jwt.refreshTtl, issuer: 'course-platform' }
  );
}

function verifyAccessToken(token) {
  try {
    return jwt.verify(token, config.jwt.accessSecret, { issuer: 'course-platform' });
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw ApiError.unauthorized('Access-токен истёк');
    }
    throw ApiError.unauthorized('Некорректный access-токен');
  }
}

function verifyRefreshToken(token) {
  try {
    return jwt.verify(token, config.jwt.refreshSecret, { issuer: 'course-platform' });
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw ApiError.unauthorized('Refresh-токен истёк, войдите заново');
    }
    throw ApiError.unauthorized('Некорректный refresh-токен');
  }
}

// Refresh-токен хранится в БД в виде sha256-хэша: по украденной БД токены не восстановить,
// а при logout хэш затирается — токен становится недействительным.
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function buildTokenPair(user) {
  const tokenId = crypto.randomUUID();
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user, tokenId);
  return { accessToken, refreshToken, tokenId };
}

module.exports = {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  hashToken,
  buildTokenPair,
};
