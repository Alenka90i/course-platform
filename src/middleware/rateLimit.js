const rateLimit = require('express-rate-limit');
const config = require('../config/env');

// В тестах лимит мешает прогонам, поэтому отключаем его.
const skip = () => config.isTest;

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  skip,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { status: 429, message: 'Слишком много попыток, попробуйте позже' } },
});

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  skip,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { status: 429, message: 'Слишком много запросов, попробуйте позже' } },
});

module.exports = { authLimiter, apiLimiter };
