const request = require('supertest');
const app = require('../src/app');
const { User } = require('../src/models');

const API = '/api';

async function registerUser(overrides = {}) {
  const payload = {
    email: overrides.email || `user${Date.now()}${Math.random().toString(16).slice(2)}@example.com`,
    password: overrides.password || 'Password123',
    name: overrides.name || 'Тестовый Пользователь',
    ...(overrides.role ? { role: overrides.role } : {}),
  };

  const res = await request(app).post(`${API}/auth/register`).send(payload);
  return { res, payload };
}

/** Создаёт пользователя через API и возвращает токены + запись из БД. */
async function createUser({ role = 'student', email, name, password = 'Password123' } = {}) {
  // admin нельзя создать публичной регистрацией — сначала student, затем повышаем роль.
  const { res, payload } = await registerUser({
    role: role === 'admin' ? undefined : role,
    email,
    name,
    password,
  });
  if (res.status !== 201) {
    throw new Error(`Не удалось создать пользователя: ${res.status} ${JSON.stringify(res.body)}`);
  }

  // Роль admin нельзя получить регистрацией — выставляем через модель, как это делает админ.
  if (role === 'admin') {
    await User.update({ role: 'admin' }, { where: { email: res.body.user.email } });
    const login = await request(app)
      .post(`${API}/auth/login`)
      .send({ email: res.body.user.email, password });
    return { user: login.body.user, accessToken: login.body.accessToken, refreshToken: login.body.refreshToken, password };
  }

  return {
    user: res.body.user,
    accessToken: res.body.accessToken,
    refreshToken: res.body.refreshToken,
    password: payload.password,
  };
}

const auth = (token) => ({ Authorization: `Bearer ${token}` });

module.exports = { app, API, request, auth, registerUser, createUser };
