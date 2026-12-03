const { app, API, request, auth, createUser } = require('./helpers');
const { User } = require('../src/models');

describe('Аутентификация', () => {
  describe('POST /api/auth/register', () => {
    it('регистрирует пользователя и возвращает пару токенов с ролью student', async () => {
      const res = await request(app).post(`${API}/auth/register`).send({
        email: 'new@example.com',
        password: 'Password123',
        name: 'Новый Пользователь',
      });

      expect(res.status).toBe(201);
      expect(res.body.user).toMatchObject({ email: 'new@example.com', role: 'student' });
      expect(res.body.user).not.toHaveProperty('passwordHash');
      expect(typeof res.body.accessToken).toBe('string');
      expect(typeof res.body.refreshToken).toBe('string');

      const stored = await User.findOne({ where: { email: 'new@example.com' } });
      expect(stored.passwordHash).not.toBe('Password123');
      expect(stored.passwordHash.length).toBeGreaterThan(20);
    });

    it('позволяет выбрать роль instructor при регистрации', async () => {
      const res = await request(app)
        .post(`${API}/auth/register`)
        .send({ email: 'teacher@example.com', password: 'Password123', name: 'Учитель', role: 'instructor' });

      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe('instructor');
    });

    it('не даёт зарегистрироваться с ролью admin', async () => {
      const res = await request(app)
        .post(`${API}/auth/register`)
        .send({ email: 'hacker@example.com', password: 'Password123', name: 'Хакер', role: 'admin' });

      expect(res.status).toBe(400);
      expect(res.body.error.message).toBe('Ошибка валидации данных');
    });

    it('отклоняет дубликат email с кодом 409', async () => {
      await createUser({ email: 'dup@example.com' });
      const res = await request(app)
        .post(`${API}/auth/register`)
        .send({ email: 'dup@example.com', password: 'Password123', name: 'Дубликат' });

      expect(res.status).toBe(409);
    });

    it('отклоняет короткий пароль и некорректный email', async () => {
      const res = await request(app)
        .post(`${API}/auth/register`)
        .send({ email: 'not-an-email', password: '123', name: 'А' });

      expect(res.status).toBe(400);
      const fields = res.body.error.details.map((d) => d.field);
      expect(fields).toEqual(expect.arrayContaining(['body.email', 'body.password', 'body.name']));
    });
  });

  describe('POST /api/auth/login', () => {
    it('возвращает токены при верных данных', async () => {
      const { user } = await createUser({ email: 'login@example.com' });

      const res = await request(app)
        .post(`${API}/auth/login`)
        .send({ email: 'login@example.com', password: 'Password123' });

      expect(res.status).toBe(200);
      expect(res.body.user.id).toBe(user.id);
      expect(res.body.accessToken).toBeDefined();
      expect(res.body.refreshToken).toBeDefined();
    });

    it('отдаёт 401 при неверном пароле и при отсутствующем пользователе', async () => {
      await createUser({ email: 'wrong@example.com' });

      const badPassword = await request(app)
        .post(`${API}/auth/login`)
        .send({ email: 'wrong@example.com', password: 'nope-nope' });
      const noUser = await request(app)
        .post(`${API}/auth/login`)
        .send({ email: 'ghost@example.com', password: 'Password123' });

      expect(badPassword.status).toBe(401);
      expect(noUser.status).toBe(401);
      expect(badPassword.body.error.message).toBe(noUser.body.error.message);
    });
  });

  describe('Токены', () => {
    it('GET /api/auth/me требует access-токен', async () => {
      const anonymous = await request(app).get(`${API}/auth/me`);
      expect(anonymous.status).toBe(401);

      const { accessToken, user } = await createUser();
      const res = await request(app).get(`${API}/auth/me`).set(auth(accessToken));
      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe(user.id);
    });

    it('отклоняет мусорный токен', async () => {
      const res = await request(app).get(`${API}/auth/me`).set(auth('broken.token.value'));
      expect(res.status).toBe(401);
      expect(res.body.error.message).toMatch(/Некорректный access-токен/);
    });

    it('обновляет пару токенов по refresh-токену и делает старый refresh недействительным', async () => {
      const { refreshToken } = await createUser({ email: 'refresh@example.com' });

      const refreshed = await request(app).post(`${API}/auth/refresh`).send({ refreshToken });
      expect(refreshed.status).toBe(200);
      expect(refreshed.body.accessToken).toBeDefined();
      expect(refreshed.body.refreshToken).not.toBe(refreshToken);

      // Повторное использование старого refresh-токена должно быть отклонено (rotation).
      const reused = await request(app).post(`${API}/auth/refresh`).send({ refreshToken });
      expect(reused.status).toBe(401);
    });

    it('после logout refresh-токен отозван', async () => {
      const { accessToken, refreshToken } = await createUser({ email: 'logout@example.com' });

      const logout = await request(app).post(`${API}/auth/logout`).set(auth(accessToken));
      expect(logout.status).toBe(200);

      const refreshed = await request(app).post(`${API}/auth/refresh`).send({ refreshToken });
      expect(refreshed.status).toBe(401);
    });
  });
});
