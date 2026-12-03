/**
 * SSL-режим подключения к Postgres.
 *
 * Регрессионный тест: раньше в production SSL включался безусловно, и приложение
 * не поднималось с базой из docker-compose («The server does not support SSL
 * connections»). Здесь зафиксировано правило: SSL — только для внешних хостов.
 */
const { shouldUseSsl, isInternalHost } = require('../src/utils/dbSsl');

describe('SSL для Postgres', () => {
  test('база из docker-compose подключается без SSL', () => {
    expect(shouldUseSsl('postgres://course:coursepass@db:5432/course_platform')).toBe(false);
  });

  test('локальный Postgres подключается без SSL', () => {
    expect(shouldUseSsl('postgres://user:pass@localhost:5432/db')).toBe(false);
    expect(shouldUseSsl('postgres://user:pass@127.0.0.1:5432/db')).toBe(false);
  });

  test('внутренние адреса Railway и Render подключаются без SSL', () => {
    expect(shouldUseSsl('postgres://u:p@postgres.railway.internal:5432/railway')).toBe(false);
    expect(shouldUseSsl('postgres://u:p@dpg-abc123-a/db')).toBe(false);
  });

  test('внешний managed-Postgres подключается по SSL', () => {
    expect(shouldUseSsl('postgres://u:p@containers-us-west-1.railway.app:6543/railway')).toBe(true);
    expect(shouldUseSsl('postgres://u:p@dpg-abc123-a.oregon-postgres.render.com/db')).toBe(true);
    expect(shouldUseSsl('postgres://u:p@ep-cool-1.eu-central-1.aws.neon.tech/neondb')).toBe(true);
  });

  test('DB_SSL переопределяет автоопределение', () => {
    expect(shouldUseSsl('postgres://u:p@db:5432/x', 'true')).toBe(true);
    expect(shouldUseSsl('postgres://u:p@external.example.com/x', 'false')).toBe(false);
  });

  test('sslmode=disable в строке подключения имеет приоритет', () => {
    expect(shouldUseSsl('postgres://u:p@external.example.com/x?sslmode=disable')).toBe(false);
  });

  test('isInternalHost распознаёт служебные имена', () => {
    expect(isInternalHost('db')).toBe(true);
    expect(isInternalHost('postgres.railway.internal')).toBe(true);
    expect(isInternalHost('myapp.local')).toBe(true);
    expect(isInternalHost('dpg-xyz-a')).toBe(true);
    expect(isInternalHost('example.com')).toBe(false);
  });
});
