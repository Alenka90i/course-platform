const { app, API, request, auth, createUser } = require('./helpers');

async function publishedCourse(instructor, overrides = {}) {
  const res = await request(app)
    .post(`${API}/courses`)
    .set(auth(instructor.accessToken))
    .send({ title: 'Курс для записи', category: 'backend', price: 2000, ...overrides });
  const course = res.body.data;

  await request(app)
    .post(`${API}/courses/${course.id}/lessons`)
    .set(auth(instructor.accessToken))
    .send({ title: 'Урок для публикации' });
  await request(app).patch(`${API}/courses/${course.id}/publish`).set(auth(instructor.accessToken));

  return course;
}

describe('Записи на курсы и права доступа', () => {
  let instructor;
  let student;
  let otherStudent;
  let admin;
  let course;

  beforeEach(async () => {
    instructor = await createUser({ role: 'instructor', email: 'ei@example.com' });
    student = await createUser({ role: 'student', email: 'es@example.com' });
    otherStudent = await createUser({ role: 'student', email: 'es2@example.com' });
    admin = await createUser({ role: 'admin', email: 'ea@example.com' });
    course = await publishedCourse(instructor);
  });

  it('студент записывается на опубликованный курс', async () => {
    const res = await request(app)
      .post(`${API}/enrollments`)
      .set(auth(student.accessToken))
      .send({ courseId: course.id });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      studentId: student.user.id,
      courseId: course.id,
      status: 'active',
      progress: 0,
    });
    expect(res.body.data.course.title).toBe('Курс для записи');
  });

  it('нельзя записаться дважды (409) и на собственный курс (400)', async () => {
    await request(app).post(`${API}/enrollments`).set(auth(student.accessToken)).send({ courseId: course.id });

    const twice = await request(app)
      .post(`${API}/enrollments`)
      .set(auth(student.accessToken))
      .send({ courseId: course.id });
    expect(twice.status).toBe(409);

    const own = await request(app)
      .post(`${API}/enrollments`)
      .set(auth(instructor.accessToken))
      .send({ courseId: course.id });
    expect(own.status).toBe(400);
  });

  it('нельзя записаться на черновик', async () => {
    const draftRes = await request(app)
      .post(`${API}/courses`)
      .set(auth(instructor.accessToken))
      .send({ title: 'Черновик без публикации', category: 'backend' });

    const res = await request(app)
      .post(`${API}/enrollments`)
      .set(auth(student.accessToken))
      .send({ courseId: draftRes.body.data.id });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/опубликованный/);
  });

  it('студент видит только свои записи, админ — все', async () => {
    await request(app).post(`${API}/enrollments`).set(auth(student.accessToken)).send({ courseId: course.id });
    await request(app).post(`${API}/enrollments`).set(auth(otherStudent.accessToken)).send({ courseId: course.id });

    const mine = await request(app).get(`${API}/enrollments`).set(auth(student.accessToken));
    expect(mine.status).toBe(200);
    expect(mine.body.meta.total).toBe(1);
    expect(mine.body.data[0].studentId).toBe(student.user.id);

    const all = await request(app).get(`${API}/enrollments`).set(auth(admin.accessToken));
    expect(all.body.meta.total).toBe(2);
  });

  it('студент обновляет прогресс своей записи', async () => {
    const created = await request(app)
      .post(`${API}/enrollments`)
      .set(auth(student.accessToken))
      .send({ courseId: course.id });

    const res = await request(app)
      .patch(`${API}/enrollments/${created.body.data.id}`)
      .set(auth(student.accessToken))
      .send({ progress: 65 });

    expect(res.status).toBe(200);
    expect(res.body.data.progress).toBe(65);
  });

  it('статус completed автоматически ставит прогресс 100', async () => {
    const created = await request(app)
      .post(`${API}/enrollments`)
      .set(auth(student.accessToken))
      .send({ courseId: course.id });

    const res = await request(app)
      .patch(`${API}/enrollments/${created.body.data.id}`)
      .set(auth(student.accessToken))
      .send({ status: 'completed' });

    expect(res.body.data).toMatchObject({ status: 'completed', progress: 100 });
  });

  it('чужую запись нельзя изменить или удалить (403), админ может', async () => {
    const created = await request(app)
      .post(`${API}/enrollments`)
      .set(auth(student.accessToken))
      .send({ courseId: course.id });
    const id = created.body.data.id;

    const patch = await request(app)
      .patch(`${API}/enrollments/${id}`)
      .set(auth(otherStudent.accessToken))
      .send({ progress: 10 });
    expect(patch.status).toBe(403);
    expect(patch.body.error.message).toMatch(/собственную запись/);

    const del = await request(app).delete(`${API}/enrollments/${id}`).set(auth(otherStudent.accessToken));
    expect(del.status).toBe(403);

    const byAdmin = await request(app).delete(`${API}/enrollments/${id}`).set(auth(admin.accessToken));
    expect(byAdmin.status).toBe(204);
  });

  it('прогресс вне диапазона 0..100 отклоняется', async () => {
    const created = await request(app)
      .post(`${API}/enrollments`)
      .set(auth(student.accessToken))
      .send({ courseId: course.id });

    const res = await request(app)
      .patch(`${API}/enrollments/${created.body.data.id}`)
      .set(auth(student.accessToken))
      .send({ progress: 150 });

    expect(res.status).toBe(400);
  });

  it('автор курса видит список своих студентов, посторонний — нет', async () => {
    await request(app).post(`${API}/enrollments`).set(auth(student.accessToken)).send({ courseId: course.id });

    const owner = await request(app)
      .get(`${API}/courses/${course.id}/students`)
      .set(auth(instructor.accessToken));
    expect(owner.status).toBe(200);
    expect(owner.body.data[0].student.email).toBe('es@example.com');

    const stranger = await request(app)
      .get(`${API}/courses/${course.id}/students`)
      .set(auth(otherStudent.accessToken));
    expect(stranger.status).toBe(403);
  });

  it('фильтр по статусу в списке записей', async () => {
    const created = await request(app)
      .post(`${API}/enrollments`)
      .set(auth(student.accessToken))
      .send({ courseId: course.id });
    await request(app)
      .patch(`${API}/enrollments/${created.body.data.id}`)
      .set(auth(student.accessToken))
      .send({ status: 'completed' });

    const completed = await request(app)
      .get(`${API}/enrollments?status=completed`)
      .set(auth(student.accessToken));
    const active = await request(app).get(`${API}/enrollments?status=active`).set(auth(student.accessToken));

    expect(completed.body.meta.total).toBe(1);
    expect(active.body.meta.total).toBe(0);
  });
});

describe('Административные функции', () => {
  let admin;
  let student;

  beforeEach(async () => {
    admin = await createUser({ role: 'admin', email: 'adm@example.com' });
    student = await createUser({ role: 'student', email: 'st@example.com' });
  });

  it('админ получает список пользователей с пагинацией и фильтром по роли', async () => {
    const res = await request(app).get(`${API}/auth/users?role=student&search=st@`).set(auth(admin.accessToken));

    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(1);
    expect(res.body.data[0].email).toBe('st@example.com');
    expect(res.body.data[0]).not.toHaveProperty('passwordHash');
  });

  it('студент не имеет доступа к списку пользователей (403)', async () => {
    const res = await request(app).get(`${API}/auth/users`).set(auth(student.accessToken));

    expect(res.status).toBe(403);
    expect(res.body.error.message).toMatch(/admin/);
  });

  it('админ меняет роль пользователя и не может менять свою', async () => {
    const res = await request(app)
      .patch(`${API}/auth/users/${student.user.id}/role`)
      .set(auth(admin.accessToken))
      .send({ role: 'instructor' });

    expect(res.status).toBe(200);
    expect(res.body.data.role).toBe('instructor');

    const self = await request(app)
      .patch(`${API}/auth/users/${admin.user.id}/role`)
      .set(auth(admin.accessToken))
      .send({ role: 'student' });
    expect(self.status).toBe(400);
  });

  it('статистика записей доступна только админу', async () => {
    const asAdmin = await request(app).get(`${API}/enrollments/stats`).set(auth(admin.accessToken));
    expect(asAdmin.status).toBe(200);
    expect(Array.isArray(asAdmin.body.data)).toBe(true);

    const asStudent = await request(app).get(`${API}/enrollments/stats`).set(auth(student.accessToken));
    expect(asStudent.status).toBe(403);
  });
});
