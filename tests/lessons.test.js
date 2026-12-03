const { app, API, request, auth, createUser } = require('./helpers');

async function publishedCourseWithLessons(instructor, count = 3) {
  const courseRes = await request(app)
    .post(`${API}/courses`)
    .set(auth(instructor.accessToken))
    .send({ title: 'Курс с уроками', category: 'backend', price: 1500 });

  const course = courseRes.body.data;
  const types = ['text', 'video', 'quiz'];

  for (let i = 1; i <= count; i += 1) {
    await request(app)
      .post(`${API}/courses/${course.id}/lessons`)
      .set(auth(instructor.accessToken))
      .send({ title: `Урок ${i}`, type: types[(i - 1) % 3], durationMinutes: i * 10 });
  }

  await request(app).patch(`${API}/courses/${course.id}/publish`).set(auth(instructor.accessToken));
  return course;
}

describe('Уроки', () => {
  let instructor;
  let otherInstructor;
  let student;
  let course;

  beforeEach(async () => {
    instructor = await createUser({ role: 'instructor', email: 'li@example.com' });
    otherInstructor = await createUser({ role: 'instructor', email: 'lo@example.com' });
    student = await createUser({ role: 'student', email: 'ls@example.com' });
    course = await publishedCourseWithLessons(instructor, 3);
  });

  it('список уроков опубликованного курса доступен гостю, позиции по порядку', async () => {
    const res = await request(app).get(`${API}/courses/${course.id}/lessons`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(3);
    expect(res.body.meta.total).toBe(3);
    expect(res.body.data.map((l) => l.position)).toEqual([1, 2, 3]);
  });

  it('фильтрует уроки по типу и ищет по названию', async () => {
    const byType = await request(app).get(`${API}/courses/${course.id}/lessons?type=video`);
    expect(byType.body.data).toHaveLength(1);
    expect(byType.body.data[0].type).toBe('video');

    const bySearch = await request(app).get(`${API}/courses/${course.id}/lessons?search=Урок 2`);
    expect(bySearch.body.meta.total).toBe(1);
    expect(bySearch.body.data[0].title).toBe('Урок 2');
  });

  it('пагинация уроков работает', async () => {
    const res = await request(app).get(`${API}/courses/${course.id}/lessons?page=2&limit=2`);

    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta).toMatchObject({ total: 3, page: 2, limit: 2, totalPages: 2, hasPrevPage: true, hasNextPage: false });
  });

  it('владелец курса создаёт, обновляет и удаляет урок', async () => {
    const created = await request(app)
      .post(`${API}/courses/${course.id}/lessons`)
      .set(auth(instructor.accessToken))
      .send({ title: 'Новый урок', type: 'video', durationMinutes: 45 });

    expect(created.status).toBe(201);
    expect(created.body.data.position).toBe(4);

    const updated = await request(app)
      .put(`${API}/lessons/${created.body.data.id}`)
      .set(auth(instructor.accessToken))
      .send({ title: 'Обновлённый урок', durationMinutes: 50 });

    expect(updated.status).toBe(200);
    expect(updated.body.data.title).toBe('Обновлённый урок');

    const removed = await request(app)
      .delete(`${API}/lessons/${created.body.data.id}`)
      .set(auth(instructor.accessToken));
    expect(removed.status).toBe(204);
  });

  it('студент не может добавить урок (403), другой инструктор не может изменить чужой урок (403)', async () => {
    const byStudent = await request(app)
      .post(`${API}/courses/${course.id}/lessons`)
      .set(auth(student.accessToken))
      .send({ title: 'Урок от студента' });
    expect(byStudent.status).toBe(403);

    const lessonId = (await request(app).get(`${API}/courses/${course.id}/lessons`)).body.data[0].id;
    const byOther = await request(app)
      .put(`${API}/lessons/${lessonId}`)
      .set(auth(otherInstructor.accessToken))
      .send({ title: 'Подмена' });
    expect(byOther.status).toBe(403);
    expect(byOther.body.error.message).toMatch(/только автор курса/);
  });

  it('уроки черновика скрыты от гостя', async () => {
    const draftRes = await request(app)
      .post(`${API}/courses`)
      .set(auth(instructor.accessToken))
      .send({ title: 'Черновик с уроками курса', category: 'backend' });
    const draft = draftRes.body.data;

    await request(app)
      .post(`${API}/courses/${draft.id}/lessons`)
      .set(auth(instructor.accessToken))
      .send({ title: 'Скрытый урок' });

    const guest = await request(app).get(`${API}/courses/${draft.id}/lessons`);
    expect(guest.status).toBe(403);

    const owner = await request(app)
      .get(`${API}/courses/${draft.id}/lessons`)
      .set(auth(instructor.accessToken));
    expect(owner.status).toBe(200);
  });
});
