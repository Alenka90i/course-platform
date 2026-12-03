const { ValidationError, UniqueConstraintError, ForeignKeyConstraintError } = require('sequelize');
const config = require('../config/env');
const { ApiError } = require('../utils/ApiError');

function notFoundHandler(req, res, next) {
  next(ApiError.notFound(`Маршрут ${req.method} ${req.originalUrl} не найден`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = err.status || 500;
  let message = err.message || 'Внутренняя ошибка сервера';
  let details = err.details;

  if (err instanceof UniqueConstraintError) {
    status = 409;
    message = 'Запись с такими данными уже существует';
    details = err.errors.map((e) => ({ field: e.path, message: e.message }));
  } else if (err instanceof ForeignKeyConstraintError) {
    status = 400;
    message = 'Связанная запись не существует';
  } else if (err instanceof ValidationError) {
    status = 400;
    message = 'Ошибка валидации данных';
    details = err.errors.map((e) => ({ field: e.path, message: e.message }));
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Некорректный JSON в теле запроса';
  }

  if (status >= 500) {
    console.error('[error]', err);
  }

  const body = { error: { status, message } };
  if (details) body.error.details = details;
  if (status >= 500 && !config.isProduction) body.error.stack = err.stack;

  res.status(status).json(body);
}

module.exports = { notFoundHandler, errorHandler };
