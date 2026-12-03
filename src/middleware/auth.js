const { User } = require('../models');
const { ApiError } = require('../utils/ApiError');
const { verifyAccessToken } = require('../utils/tokens');

function extractToken(req) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return null;
  return token.trim();
}

/**
 * Проверяет access-токен, подгружает пользователя из БД
 * и кладёт его в req.user. Без валидного токена — 401.
 */
async function authenticate(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) throw ApiError.unauthorized('Заголовок Authorization: Bearer <token> обязателен');

    const payload = verifyAccessToken(token);
    const user = await User.findByPk(payload.sub);
    if (!user) throw ApiError.unauthorized('Пользователь из токена не найден');

    req.user = user;
    req.tokenPayload = payload;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Мягкая аутентификация: если токен есть и валиден — заполняет req.user,
 * если нет — просто идёт дальше как гость.
 * Нужна для публичных списков, где админ видит больше, чем гость.
 */
async function optionalAuthenticate(req, res, next) {
  const token = extractToken(req);
  if (!token) return next();
  try {
    const payload = verifyAccessToken(token);
    const user = await User.findByPk(payload.sub);
    if (user) req.user = user;
  } catch (err) {
    // Невалидный токен для публичного маршрута не ошибка — работаем как гость.
  }
  next();
}

/**
 * Ограничение по ролям: requireRole('admin') или requireRole('admin', 'instructor').
 * Используется только после authenticate.
 */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.role)) {
      return next(
        ApiError.forbidden(`Действие доступно ролям: ${roles.join(', ')}. Ваша роль: ${req.user.role}`)
      );
    }
    return next();
  };
}

module.exports = { authenticate, optionalAuthenticate, requireRole, extractToken };
