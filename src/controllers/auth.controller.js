const { User } = require('../models');
const { ApiError } = require('../utils/ApiError');
const { buildTokenPair, hashToken, verifyRefreshToken } = require('../utils/tokens');
const { buildPaginatedResponse, getPagination } = require('../utils/pagination');
const { contains } = require('../utils/search');
const { Op } = require('sequelize');

async function issueTokens(user) {
  const { accessToken, refreshToken, tokenId } = buildTokenPair(user);
  user.refreshTokenHash = hashToken(`${refreshToken}:${tokenId}`);
  await user.save();
  return { accessToken, refreshToken };
}

async function register(req, res, next) {
  try {
    const { email, password, name, role } = req.validated.body;

    const existing = await User.findOne({ where: { email: email.toLowerCase() } });
    if (existing) throw ApiError.conflict('Пользователь с таким email уже зарегистрирован');

    const passwordHash = await User.hashPassword(password);
    // role: 'admin' через публичную регистрацию недоступен — только student/instructor.
    const user = await User.create({ email, passwordHash, name, role: role || 'student' });
    const tokens = await issueTokens(user);

    res.status(201).json({ user: user.toJSON(), ...tokens });
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.validated.body;
    const user = await User.findOne({ where: { email: email.toLowerCase() } });

    // Одинаковый ответ для «нет пользователя» и «неверный пароль» — не раскрываем базу.
    if (!user || !(await user.validatePassword(password))) {
      throw ApiError.unauthorized('Неверный email или пароль');
    }

    const tokens = await issueTokens(user);
    res.json({ user: user.toJSON(), ...tokens });
  } catch (err) {
    next(err);
  }
}

async function refresh(req, res, next) {
  try {
    const { refreshToken } = req.validated.body;
    const payload = verifyRefreshToken(refreshToken);

    const user = await User.findByPk(payload.sub);
    if (!user) throw ApiError.unauthorized('Пользователь не найден');

    const expected = hashToken(`${refreshToken}:${payload.jti}`);
    if (!user.refreshTokenHash || user.refreshTokenHash !== expected) {
      throw ApiError.unauthorized('Refresh-токен отозван, войдите заново');
    }

    const tokens = await issueTokens(user);
    res.json({ user: user.toJSON(), ...tokens });
  } catch (err) {
    next(err);
  }
}

async function logout(req, res, next) {
  try {
    req.user.refreshTokenHash = null;
    await req.user.save();
    res.json({ message: 'Вы вышли из системы, refresh-токен отозван' });
  } catch (err) {
    next(err);
  }
}

async function me(req, res, next) {
  try {
    res.json({ data: req.user.toJSON() });
  } catch (err) {
    next(err);
  }
}

async function updateMe(req, res, next) {
  try {
    const data = req.validated.body;
    if (data.email && data.email.toLowerCase() !== req.user.email) {
      const taken = await User.findOne({ where: { email: data.email.toLowerCase() } });
      if (taken) throw ApiError.conflict('Этот email уже занят');
    }
    await req.user.update(data);
    res.json({ data: req.user.toJSON() });
  } catch (err) {
    next(err);
  }
}

// ADMIN: список пользователей с фильтрацией и пагинацией
async function listUsers(req, res, next) {
  try {
    const { page, limit, offset } = getPagination(req.query);
    const where = {};

    if (req.query.role && User.ROLES.includes(req.query.role)) where.role = req.query.role;
    if (req.query.search) {
      where[Op.or] = [{ email: contains(req.query.search) }, { name: contains(req.query.search) }];
    }

    const { rows, count } = await User.findAndCountAll({
      where,
      limit,
      offset,
      order: [['createdAt', 'DESC']],
    });

    res.json(buildPaginatedResponse({ rows: rows.map((u) => u.toJSON()), count, page, limit }));
  } catch (err) {
    next(err);
  }
}

// ADMIN: смена роли пользователя
async function changeRole(req, res, next) {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) throw ApiError.notFound('Пользователь не найден');
    if (user.id === req.user.id) throw ApiError.badRequest('Нельзя изменить собственную роль');

    await user.update({ role: req.validated.body.role });
    res.json({ data: user.toJSON() });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  register,
  login,
  refresh,
  logout,
  me,
  updateMe,
  listUsers,
  changeRole,
};
