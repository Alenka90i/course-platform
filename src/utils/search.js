const { Op } = require('sequelize');
const { sequelize } = require('../config/database');

/**
 * ILIKE есть только в Postgres. В SQLite LIKE и так регистронезависим для ASCII,
 * поэтому выбираем оператор по диалекту — код одинаково работает локально и на деплое.
 */
const likeOperator = sequelize.getDialect() === 'postgres' ? Op.iLike : Op.like;

function contains(value) {
  return { [likeOperator]: `%${value}%` };
}

module.exports = { contains, likeOperator };
