require('dotenv').config();

const env = process.env.NODE_ENV || 'development';
const isProduction = env === 'production';
const isTest = env === 'test';

const DEV_ACCESS_SECRET = 'dev-access-secret-change-me';
const DEV_REFRESH_SECRET = 'dev-refresh-secret-change-me';

const accessSecret = process.env.JWT_ACCESS_SECRET || DEV_ACCESS_SECRET;
const refreshSecret = process.env.JWT_REFRESH_SECRET || DEV_REFRESH_SECRET;

if (isProduction) {
  if (accessSecret === DEV_ACCESS_SECRET || refreshSecret === DEV_REFRESH_SECRET) {
    // В продакшене секреты по умолчанию — прямая уязвимость, поэтому падаем сразу.
    throw new Error(
      'JWT_ACCESS_SECRET и JWT_REFRESH_SECRET должны быть заданы в production окружении'
    );
  }
}

module.exports = {
  env,
  isProduction,
  isTest,
  port: Number(process.env.PORT || 3000),
  db: {
    url: process.env.DATABASE_URL || null,
    storage: process.env.DB_STORAGE || './data/database.sqlite',
    logging: process.env.DB_LOGGING === 'true',
  },
  jwt: {
    accessSecret,
    refreshSecret,
    accessTtl: process.env.JWT_ACCESS_TTL || '15m',
    refreshTtl: process.env.JWT_REFRESH_TTL || '7d',
  },
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS || (isTest ? 4 : 10)),
};
