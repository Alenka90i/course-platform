/**
 * Определяет, нужно ли включать SSL при подключении к Postgres.
 *
 * Управление — переменной DB_SSL:
 *   auto (по умолчанию) — SSL только для внешних хостов
 *   true                — всегда SSL
 *   false               — никогда
 *
 * Зачем auto: managed-Postgres (Railway/Render/Neon) требует SSL, а сервер БД
 * внутри docker-compose и локальный Postgres SSL не поддерживают и роняют
 * соединение с ошибкой «The server does not support SSL connections».
 */

/** Хосты, к которым SSL не применяется никогда. */
const INTERNAL_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '::1',
  'db',
  'postgres',
  'postgresql',
  'database',
  'host.docker.internal',
]);

/** Суффиксы внутренних адресов облачных платформ. */
const INTERNAL_SUFFIXES = ['.internal', '.local', '.svc', '.lan'];

function getHost(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

function isInternalHost(host) {
  const h = String(host || '').toLowerCase();
  if (!h) return false;
  if (INTERNAL_HOSTS.has(h)) return true;
  if (INTERNAL_SUFFIXES.some((suffix) => h.endsWith(suffix))) return true;
  // Render отдаёт внутреннее имя БД без домена: dpg-xxxxxxxx-a
  return /^dpg-[a-z0-9-]+$/.test(h);
}

function shouldUseSsl(url, mode = process.env.DB_SSL || 'auto') {
  const normalized = String(mode).toLowerCase();

  if (normalized === 'true') return true;
  if (normalized === 'false') return false;

  // auto: явный sslmode=disable в строке подключения имеет приоритет
  if (/[?&]sslmode=disable\b/.test(String(url || ''))) return false;
  return !isInternalHost(getHost(url));
}

module.exports = { shouldUseSsl, isInternalHost };
