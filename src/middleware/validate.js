const { ApiError } = require('../utils/ApiError');

/**
 * Валидация через zod: validate({ body: schema, query: schema, params: schema }).
 * Возвращает 400 с перечнем полей при ошибке.
 */
function validate(schemas = {}) {
  return (req, res, next) => {
    const errors = [];

    for (const [key, schema] of Object.entries(schemas)) {
      const result = schema.safeParse(req[key] ?? {});
      if (!result.success) {
        for (const issue of result.error.issues) {
          errors.push({
            field: issue.path.length ? `${key}.${issue.path.join('.')}` : key,
            message: issue.message,
          });
        }
      } else if (key !== 'params') {
        // В express 5 req.query только для чтения, поэтому складываем разобранные данные отдельно.
        req.validated = req.validated || {};
        req.validated[key] = result.data;
      } else {
        req.validated = req.validated || {};
        req.validated[key] = result.data;
      }
    }

    if (errors.length) return next(ApiError.badRequest('Ошибка валидации данных', errors));
    return next();
  };
}

module.exports = { validate };
