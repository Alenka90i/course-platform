const { ApiError } = require('./ApiError');

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

/**
 * Единый формат пагинации для всех GET-списков.
 * ?page=2&limit=5  ->  { limit: 5, offset: 5, page: 2 }
 */
function getPagination(query = {}) {
  const page = Number.parseInt(query.page, 10);
  const limit = Number.parseInt(query.limit, 10);

  const safePage = Number.isFinite(page) && page > 0 ? page : 1;
  const safeLimit = Number.isFinite(limit) && limit > 0 ? Math.min(limit, MAX_LIMIT) : DEFAULT_LIMIT;

  if (query.limit && (!Number.isFinite(limit) || limit < 1)) {
    throw ApiError.badRequest('Параметр limit должен быть положительным целым числом');
  }

  return {
    page: safePage,
    limit: safeLimit,
    offset: (safePage - 1) * safeLimit,
  };
}

function buildPaginatedResponse({ rows, count, page, limit }) {
  const totalPages = limit > 0 ? Math.ceil(count / limit) : 0;
  return {
    data: rows,
    meta: {
      total: count,
      page,
      limit,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  };
}

module.exports = { getPagination, buildPaginatedResponse, DEFAULT_LIMIT, MAX_LIMIT };
