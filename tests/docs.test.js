const { app, request } = require('./helpers');
const spec = require('../src/docs/swagger');

describe('Swagger / документация', () => {
  it('Swagger UI доступен по /api/docs', async () => {
    const res = await request(app).get('/api/docs/');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/html/);
    expect(res.text).toContain('swagger-ui');
  });

  it('спецификация отдаётся по /api/docs.json и описывает модели в components/schemas', async () => {
    const res = await request(app).get('/api/docs.json');

    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.0.3');
    expect(Object.keys(res.body.components.schemas)).toEqual(
      expect.arrayContaining(['User', 'Course', 'Lesson', 'Enrollment', 'Error'])
    );
    expect(res.body.components.securitySchemes.bearerAuth.scheme).toBe('bearer');
  });

  it('все операции из спецификации реально существуют в приложении', async () => {
    // Подставляем заведомо существующий id вместо параметров пути.
    const missing = [];

    for (const [path, methods] of Object.entries(spec.paths)) {
      const url = path.replace(/\{\w+\}/g, '1');
      for (const method of Object.keys(methods)) {
        const res = await request(app)[method](url);
        const message = res.body?.error?.message || '';
        // «Маршрут ... не найден» означает, что в приложении такого эндпоинта нет.
        if (message.includes('Маршрут')) {
          missing.push(`${method.toUpperCase()} ${path} -> ${res.status}`);
        }
      }
    }

    expect(missing).toEqual([]);
  });
});
