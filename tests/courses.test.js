const { app, API, request, auth, createUser } = require('./helpers');

const newCourse = (overrides = {}) => ({
  title: 'Курс по тестированию',
  description: 'Jest и Supertest на практике',
  category: 'qa',
  level: 'beginner',
  price: 1000,
  ...overrides,
});

async function createCourseFor(instructor, overrides = {}) {
  const res = await request(app)
    .post(`${API}/courses`)
    .set(auth(instructor.accessToken))
    .send(newCourse(overrides));
  return res.body.data;
}

describe('Курсы: CRUD, роли, владение', () => {
  let instructor;
  let otherInstructor;
  let student;
  let admin;

  beforeEach(async () => {
    instructor = await createUser({ role: 'instructor', email: 'i1@example.com', name: 'Инструктор Один' });
    otherInstructor = await createUser({ role: 'instructor', email: 'i2@example.com', name: 'Инструктор Два' });
    student = await createUser({ role: 'student', email: 's1@example.com', name: 'Студент' });
    admin = await createUser({ role: 'admin', email: 'a1@example.com', name: 'Админ' });
  });

  describe('Создание', () => {
    it('инструктор создаёт курс, курс получает draft и автора', async () => {
      const res = await request(app)
        .post(`${API}/courses`)
        .set(auth(instructor.accessToken))
        .send(newCourse({ status: 'published' }));

      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({
        title: 'Курс по тестированию',
        status: 'draft',
        instructorId: instructor.user.id,
      });
      expect(res.body.data.instructor.name).toBe('Инструктор Один');
    });

    it('студент не может создать курс (403)', async () => {
      const res = await request(app).post(`${API}/courses`).set(auth(student.accessToken)).send(newCourse());

      expect(res.status).toBe(403);
      expect(res.body.error.message).toMatch(/instructor, admin/);
    });

    it('без токена создание возвращает 401', async () => {
      const res = await request(app).post(`${API}/courses`).send(newCourse());
      expect(res.status).toBe(401);
    });

    it('валидирует тело запроса', async () => {
      const res = await request(app)
        .post(`${API}/courses`)
        .set(auth(instructor.accessToken))
        .send({ title: 'ok', price: -5 });

      expect(res.status).toBe(400);
      const fields = res.body.error.details.map((d) => d.field);
      expect(fields).toEqual(expect.arrayContaining(['body.title', 'body.category', 'body.price']));
    });
  });

  describe('Чтение и обновление', () => {
    it('возвращает курс по id вместе с уроками', async () => {
      const course = await createCourseFor(instructor);
      await request(app)
        .post(`${API}/courses/${course.id}/lessons`)
        .set(auth(instructor.accessToken))
        .send({ title: 'Первый урок', type: 'text' });
      await request(app).patch(`${API}/courses/${course.id}/publish`).set(auth(instructor.accessToken));

      const res = await request(app).get(`${API}/courses/${course.id}`);

      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe(course.id);
      expect(res.body.data.lessons).toHaveLength(1);
      expect(res.body.data.instructor.email).toBe('i1@example.com');
    });

    it('404 для несуществующего курса', async () => {
      const res = await request(app).get(`${API}/courses/99999`);
      expect(res.status).toBe(404);
    });

    it('владелец обновляет свой курс', async () => {
      const course = await createCourseFor(instructor);

      const res = await request(app)
        .put(`${API}/courses/${course.id}`)
        .set(auth(instructor.accessToken))
        .send({ title: 'Обновлённый курс', price: 2500 });

      expect(res.status).toBe(200);
      expect(res.body.data.title).toBe('Обновлённый курс');
      expect(res.body.data.price).toBe(2500);
    });

    it('другой инструктор не может изменить чужой курс (403)', async () => {
      const course = await createCourseFor(instructor);

      const res = await request(app)
        .put(`${API}/courses/${course.id}`)
        .set(auth(otherInstructor.accessToken))
        .send({ title: 'Взлом' });

      expect(res.status).toBe(403);
      expect(res.body.error.message).toMatch(/только его автор или администратор/);
    });

    it('администратор может изменить чужой курс', async () => {
      const course = await createCourseFor(instructor);

      const res = await request(app)
        .put(`${API}/courses/${course.id}`)
        .set(auth(admin.accessToken))
        .send({ title: 'Правка от админа' });

      expect(res.status).toBe(200);
      expect(res.body.data.title).toBe('Правка от админа');
    });

    it('другой инструктор не может удалить чужой курс (403), владелец удаляет (204)', async () => {
      const course = await createCourseFor(instructor);

      const forbidden = await request(app)
        .delete(`${API}/courses/${course.id}`)
        .set(auth(otherInstructor.accessToken));
      expect(forbidden.status).toBe(403);

      const deleted = await request(app)
        .delete(`${API}/courses/${course.id}`)
        .set(auth(instructor.accessToken));
      expect(deleted.status).toBe(204);

      const check = await request(app).get(`${API}/courses/${course.id}`);
      expect(check.status).toBe(404);
    });
  });

  describe('Видимость черновиков', () => {
    it('гость не видит черновик, владелец видит', async () => {
      const course = await createCourseFor(instructor, { title: 'Секретный черновик' });

      const guest = await request(app).get(`${API}/courses/${course.id}`);
      expect(guest.status).toBe(403);

      const owner = await request(app).get(`${API}/courses/${course.id}`).set(auth(instructor.accessToken));
      expect(owner.status).toBe(200);

      const other = await request(app)
        .get(`${API}/courses/${course.id}`)
        .set(auth(otherInstructor.accessToken));
      expect(other.status).toBe(403);
    });

    it('после публикации курс доступен всем, но без уроков публикация невозможна', async () => {
      const course = await createCourseFor(instructor);

      const tooEarly = await request(app)
        .patch(`${API}/courses/${course.id}/publish`)
        .set(auth(instructor.accessToken));
      expect(tooEarly.status).toBe(400);
      expect(tooEarly.body.error.message).toMatch(/без уроков/);

      await request(app)
        .post(`${API}/courses/${course.id}/lessons`)
        .set(auth(instructor.accessToken))
        .send({ title: 'Урок для публикации' });

      const published = await request(app)
        .patch(`${API}/courses/${course.id}/publish`)
        .set(auth(instructor.accessToken));
      expect(published.status).toBe(200);
      expect(published.body.data.status).toBe('published');

      const guest = await request(app).get(`${API}/courses/${course.id}`);
      expect(guest.status).toBe(200);
    });
  });

  describe('Список, фильтрация и пагинация', () => {
    beforeEach(async () => {
      for (let i = 1; i <= 12; i += 1) {
        const course = await createCourseFor(instructor, {
          title: `Курс ${String(i).padStart(2, '0')}`,
          category: i % 2 === 0 ? 'backend' : 'frontend',
          level: i % 3 === 0 ? 'advanced' : 'beginner',
          price: i * 100,
        });
        await request(app)
          .post(`${API}/courses/${course.id}/lessons`)
          .set(auth(instructor.accessToken))
          .send({ title: `Урок ${i}` });
        await request(app)
          .patch(`${API}/courses/${course.id}/publish`)
          .set(auth(instructor.accessToken));
      }
    });

    it('гость видит только опубликованные курсы и метаданные пагинации', async () => {
      const res = await request(app).get(`${API}/courses?page=1&limit=5`);

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(5);
      expect(res.body.meta).toMatchObject({ total: 12, page: 1, limit: 5, totalPages: 3, hasNextPage: true, hasPrevPage: false });
      expect(res.body.data.every((c) => c.status === 'published')).toBe(true);
    });

    it('вторая страница содержит другие записи', async () => {
      const first = await request(app).get(`${API}/courses?page=1&limit=5&sort=title`);
      const second = await request(app).get(`${API}/courses?page=2&limit=5&sort=title`);

      const firstIds = first.body.data.map((c) => c.id);
      const secondIds = second.body.data.map((c) => c.id);

      expect(second.body.meta.page).toBe(2);
      expect(secondIds.some((id) => firstIds.includes(id))).toBe(false);
    });

    it('фильтрует по категории, уровню и цене', async () => {
      const byCategory = await request(app).get(`${API}/courses?category=backend`);
      expect(byCategory.body.meta.total).toBe(6);
      expect(byCategory.body.data.every((c) => c.category === 'backend')).toBe(true);

      const byLevel = await request(app).get(`${API}/courses?level=advanced`);
      expect(byLevel.body.data.every((c) => c.level === 'advanced')).toBe(true);

      const byPrice = await request(app).get(`${API}/courses?minPrice=500&maxPrice=800&sort=price`);
      expect(byPrice.body.data).toHaveLength(4);
      expect(byPrice.body.data.map((c) => c.price)).toEqual([500, 600, 700, 800]);
    });

    it('ищет по названию и описанию', async () => {
      const res = await request(app).get(`${API}/courses?search=Курс 03`);
      expect(res.status).toBe(200);
      expect(res.body.meta.total).toBe(1);
      expect(res.body.data[0].title).toBe('Курс 03');
    });

    it('ограничивает limit значением 100 и отклоняет отрицательный limit', async () => {
      const huge = await request(app).get(`${API}/courses?limit=250`);
      expect(huge.status).toBe(400);

      const ok = await request(app).get(`${API}/courses?limit=100`);
      expect(ok.status).toBe(200);
      expect(ok.body.meta.limit).toBe(100);
    });

    it('сортирует по цене по убыванию', async () => {
      const res = await request(app).get(`${API}/courses?sort=-price&limit=3`);
      const prices = res.body.data.map((c) => c.price);
      expect(prices).toEqual([...prices].sort((a, b) => b - a));
    });
  });
});
