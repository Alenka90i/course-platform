/**
 * Демонстрация проекта на защите — без curl и jq.
 * Работает одинаково на Windows / macOS / Linux, нужен только Node 18+.
 *
 * Один запуск, без подготовки:
 *   npm run demo
 *
 * Скрипт сам проверит сервер, при необходимости заполнит базу (npm run seed)
 * и поднимет сервер, а в конце погасит его. Если сервер уже запущен
 * (npm run dev в другом терминале) — используется он, и ничего не гасится.
 *
 * Переменная BASE_URL позволяет показать уже задеплоенный API:
 *   BASE_URL=https://your-app.up.railway.app npm run demo
 */

const { spawn } = require('node:child_process');
const path = require('node:path');

const EXPLICIT_BASE_URL = Boolean(process.env.BASE_URL);
const BASE_URL = (process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, '');
const ROOT = path.resolve(__dirname, '..');

let passed = 0;
let failed = 0;

const c = {
  reset: '\x1b[0m',
  dim: '\x1b[2m',
  bold: '\x1b[1m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
};

function section(title) {
  console.log(`\n${c.bold}${c.cyan}══ ${title} ${'═'.repeat(Math.max(0, 62 - title.length))}${c.reset}`);
}

function note(text) {
  console.log(`${c.dim}${text}${c.reset}`);
}

function ok(text, extra) {
  passed += 1;
  console.log(`${c.green}  ✔${c.reset} ${text}${extra ? ` ${c.dim}${extra}${c.reset}` : ''}`);
}

function bad(text, extra) {
  failed += 1;
  console.log(`${c.red}  ✘ ${text}${c.reset}${extra ? ` ${c.dim}${extra}${c.reset}` : ''}`);
}

function expectStatus(res, expected, label, data) {
  if (res.status === expected) {
    ok(label, `HTTP ${res.status}`);
  } else {
    bad(label, `ожидали ${expected}, получили ${res.status}${data ? ` — ${data}` : ''}`);
  }
}

async function api(path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

function short(obj) {
  const json = JSON.stringify(obj);
  return json.length > 160 ? `${json.slice(0, 157)}...` : json;
}

// ── Автоподготовка окружения ─────────────────────────────────────
// Скрипт должен работать «в один клик»: сервер не запущен — поднимаем сами,
// база пустая — сначала seed. Пользователю не нужно помнить про два терминала.

let ownedServer = null;

function runNodeScript(script, label) {
  return new Promise((resolve, reject) => {
    note(`  ${label}...`);
    const child = spawn(process.execPath, [script], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, NODE_ENV: process.env.NODE_ENV || 'development' },
    });

    let out = '';
    child.stdout.on('data', (chunk) => {
      out += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      out += chunk.toString();
    });

    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve(out);
      else reject(new Error(`${label} завершился с кодом ${code}\n${out.trim()}`));
    });
  });
}

async function waitForHealth(timeoutMs = 30000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return true;
    } catch {
      // сервер ещё поднимается — это нормально
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

async function isServerUp() {
  try {
    const res = await fetch(`${BASE_URL}/api/health`, { signal: AbortSignal.timeout(2000) });
    return res.ok;
  } catch {
    return false;
  }
}

async function bootstrap() {
  if (EXPLICIT_BASE_URL) {
    // Удалённый API — сами ничего не поднимаем.
    return isServerUp();
  }

  if (await isServerUp()) {
    note('  сервер уже запущен — использую его');
    return true;
  }

  console.log(`${c.yellow}  сервер не отвечает — готовлю окружение автоматически${c.reset}`);

  try {
    await runNodeScript('src/seed.js', 'заполняю базу демо-данными');
  } catch (err) {
    bad('npm run seed', err.message);
    return false;
  }

  note('  запускаю сервер...');
  ownedServer = spawn(process.execPath, ['src/server.js'], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, NODE_ENV: process.env.NODE_ENV || 'development' },
  });

  let serverLog = '';
  ownedServer.stdout.on('data', (chunk) => {
    serverLog += chunk.toString();
  });
  ownedServer.stderr.on('data', (chunk) => {
    serverLog += chunk.toString();
  });
  ownedServer.on('error', (err) => {
    serverLog += `\n${err.message}`;
  });

  if (await waitForHealth()) {
    note('  сервер поднят');
    return true;
  }

  bad('не удалось запустить сервер', serverLog.trim().slice(-400));
  stopServer();
  return false;
}

function stopServer() {
  if (!ownedServer) return;
  try {
    ownedServer.kill('SIGTERM');
  } catch {
    // процесс уже завершён
  }
  ownedServer = null;
}

async function main() {
  console.log(`${c.bold}Демонстрация API курсов${c.reset}`);
  note(`база: ${BASE_URL}`);

  // ── 0. Доступность ──────────────────────────────────────────────
  section('0. Сервер отвечает');

  const ready = await bootstrap();
  if (!ready) {
    console.log(`\n${c.yellow}Не удалось подготовить окружение. Проверь, что установлены зависимости: npm install${c.reset}\n`);
    process.exitCode = 1;
    return;
  }

  try {
    const health = await api('/api/health');
    if (health.status === 200 && health.data?.status === 'ok') {
      ok('/api/health', short(health.data));
    } else {
      bad('/api/health', short(health.data));
    }
  } catch (err) {
    bad(`не удалось подключиться к ${BASE_URL}`, err.message);
    process.exitCode = 1;
    return;
  }

  const docs = await api('/api/docs/');
  expectStatus(docs, 200, 'Swagger UI доступен на /api/docs');

  // ── 1. Регистрация и логин ──────────────────────────────────────
  section('1. Регистрация, логин, токены');

  const stamp = Date.now().toString().slice(-6);
  const newEmail = `demo${stamp}@example.com`;

  const reg = await api('/api/auth/register', {
    method: 'POST',
    body: { email: newEmail, password: 'Password123', name: 'Демо Студент' },
  });
  expectStatus(reg, 201, 'POST /api/auth/register — новый пользователь', `role=${reg.data?.user?.role}`);
  note(`  в ответе: user, accessToken (15m), refreshToken (7d)`);

  // Свежий студент: у сидового уже есть записи на курсы, а нам нужен чистый.
  const FRESH_STUDENT = reg.data?.accessToken;

  const dup = await api('/api/auth/register', {
    method: 'POST',
    body: { email: newEmail, password: 'Password123', name: 'Демо Студент' },
  });
  expectStatus(dup, 409, 'повторная регистрация того же email — конфликт');

  const badPass = await api('/api/auth/login', {
    method: 'POST',
    body: { email: newEmail, password: 'WrongPass123' },
  });
  expectStatus(badPass, 401, 'логин с неверным паролем — 401');

  const login = async (email, password) => {
    const res = await api('/api/auth/login', { method: 'POST', body: { email, password } });
    return res.data;
  };

  const instructorAuth = await login('instructor@example.com', 'Instructor12345');
  const studentAuth = await login('student@example.com', 'Student12345');
  const adminAuth = await login('admin@example.com', 'Admin12345');

  if (instructorAuth?.accessToken) ok('логин инструктора', `token ${instructorAuth.accessToken.slice(0, 24)}...`);
  else bad('логин инструктора', 'нет accessToken — запусти npm run seed');

  if (studentAuth?.accessToken) ok('логин студента');
  else bad('логин студента', 'нет accessToken — запусти npm run seed');

  if (adminAuth?.accessToken) ok('логин админа');
  else bad('логин админа', 'нет accessToken — запусти npm run seed');

  if (!instructorAuth?.accessToken || !studentAuth?.accessToken || !adminAuth?.accessToken) {
    console.log(`\n${c.yellow}Похоже, база не заполнена. Выполни в проекте: npm run seed${c.reset}\n`);
    process.exitCode = 1;
    return;
  }

  const TOKEN = instructorAuth.accessToken;
  const STUDENT = studentAuth.accessToken;
  const ADMIN = adminAuth.accessToken;

  const me = await api('/api/auth/me', { token: TOKEN });
  expectStatus(me, 200, 'GET /api/auth/me по access-токену', me.data?.user?.email || me.data?.email || '');

  const noToken = await api('/api/auth/me');
  expectStatus(noToken, 401, 'GET /api/auth/me без токена — 401');

  const refresh = await api('/api/auth/refresh', {
    method: 'POST',
    body: { refreshToken: instructorAuth.refreshToken },
  });
  expectStatus(refresh, 200, 'POST /api/auth/refresh — новая пара токенов');

  const rotated = await api('/api/auth/refresh', {
    method: 'POST',
    body: { refreshToken: instructorAuth.refreshToken },
  });
  expectStatus(rotated, 401, 'старый refresh после ротации — отозван');

  // ── 2. Роли ─────────────────────────────────────────────────────
  section('2. Роли: разные права');

  const studentCreate = await api('/api/courses', {
    method: 'POST',
    token: STUDENT,
    body: { title: 'Курс от студента', category: 'test' },
  });
  expectStatus(studentCreate, 403, 'студент создаёт курс — запрещено', short(studentCreate.data?.error || studentCreate.data));

  const otherInstructor = await api('/api/auth/register', {
    method: 'POST',
    body: {
      email: `other${stamp}@example.com`,
      password: 'Password123',
      name: 'Другой Инструктор',
      role: 'instructor',
    },
  });
  expectStatus(otherInstructor, 201, 'регистрация второго инструктора');
  const INSTRUCTOR2 = otherInstructor.data?.accessToken;

  const adminAsInstructor = await api('/api/courses', {
    method: 'POST',
    token: ADMIN,
    body: { title: 'Курс от админа', category: 'test', level: 'beginner', price: 1000 },
  });
  expectStatus(adminAsInstructor, 201, 'админ тоже может создавать курсы');
  if (adminAsInstructor.data?.data?.id) {
    await api(`/api/courses/${adminAsInstructor.data.data.id}`, { method: 'DELETE', token: ADMIN });
  }

  const statsStudent = await api('/api/enrollments/stats', { token: STUDENT });
  expectStatus(statsStudent, 403, 'статистика записей студенту — запрещено');
  const statsAdmin = await api('/api/enrollments/stats', { token: ADMIN });
  expectStatus(statsAdmin, 200, 'статистика записей админу — разрешено', short(statsAdmin.data?.data));

  // ── 3. Владение ресурсом ────────────────────────────────────────
  section('3. Проверка владельца ресурса');

  const created = await api('/api/courses', {
    method: 'POST',
    token: TOKEN,
    body: {
      title: `Демо-курс ${stamp}`,
      description: 'Создан во время демонстрации проекта',
      category: 'demo',
      level: 'beginner',
      price: 1000,
    },
  });
  expectStatus(created, 201, 'инструктор создаёт свой курс', `id=${created.data?.data?.id}, status=${created.data?.data?.status}`);
  const courseId = created.data?.data?.id;

  const foreignUpdate = await api(`/api/courses/${courseId}`, {
    method: 'PUT',
    token: INSTRUCTOR2,
    body: { title: 'Взлом чужого курса' },
  });
  expectStatus(foreignUpdate, 403, 'другой инструктор меняет чужой курс — 403', short(foreignUpdate.data?.error || foreignUpdate.data));

  const foreignDelete = await api(`/api/courses/${courseId}`, { method: 'DELETE', token: INSTRUCTOR2 });
  expectStatus(foreignDelete, 403, 'другой инструктор удаляет чужой курс — 403');

  const ownerUpdate = await api(`/api/courses/${courseId}`, {
    method: 'PUT',
    token: TOKEN,
    body: { price: 5500 },
  });
  expectStatus(ownerUpdate, 200, 'владелец меняет свой курс — 200', `price=${ownerUpdate.data?.data?.price}`);

  const adminUpdate = await api(`/api/courses/${courseId}`, {
    method: 'PUT',
    token: ADMIN,
    body: { title: `Демо-курс ${stamp} (правка админа)` },
  });
  expectStatus(adminUpdate, 200, 'админ может менять любой курс');

  // ── 4. CRUD ─────────────────────────────────────────────────────
  section('4. CRUD: курсы и уроки');

  const readAsGuest = await api(`/api/courses/${courseId}`);
  expectStatus(readAsGuest, 403, 'гость читает черновик — 403 (скрыт до публикации)');

  const read = await api(`/api/courses/${courseId}`, { token: TOKEN });
  expectStatus(read, 200, 'GET /api/courses/:id владельцем', `lessons=${read.data?.data?.lessons?.length ?? 0}`);

  const publishEmpty = await api(`/api/courses/${courseId}/publish`, { method: 'PATCH', token: TOKEN });
  expectStatus(publishEmpty, 400, 'публикация курса без уроков — 400', short(publishEmpty.data?.error || publishEmpty.data));

  const lesson = await api(`/api/courses/${courseId}/lessons`, {
    method: 'POST',
    token: TOKEN,
    body: { title: 'Первый урок', type: 'video', durationMinutes: 20 },
  });
  expectStatus(lesson, 201, 'POST /api/courses/:id/lessons', `position=${lesson.data?.data?.position}`);

  const lesson2 = await api(`/api/courses/${courseId}/lessons`, {
    method: 'POST',
    token: TOKEN,
    body: { title: 'Второй урок', type: 'quiz', durationMinutes: 10 },
  });
  expectStatus(lesson2, 201, 'второй урок (позиция по порядку)', `position=${lesson2.data?.data?.position}`);
  const lessonId = lesson.data?.data?.id;

  const draftLesson = await api(`/api/lessons/${lessonId}`);
  expectStatus(draftLesson, 403, 'гость читает урок черновика — 403', short(draftLesson.data?.error || draftLesson.data));

  const ownerDraftLesson = await api(`/api/lessons/${lessonId}`, { token: TOKEN });
  expectStatus(ownerDraftLesson, 200, 'владелец читает свой урок черновика', short(ownerDraftLesson.data?.data?.title));

  const publish = await api(`/api/courses/${courseId}/publish`, { method: 'PATCH', token: TOKEN });
  expectStatus(publish, 200, 'публикация курса с уроками', `status=${publish.data?.data?.status}`);

  const publicLesson = await api(`/api/lessons/${lessonId}`);
  expectStatus(publicLesson, 200, 'после публикации урок доступен всем');

  const del = await api(`/api/courses/${courseId}`, { method: 'DELETE', token: TOKEN });
  expectStatus(del, 204, 'DELETE /api/courses/:id владельцем');

  const gone = await api(`/api/courses/${courseId}`);
  expectStatus(gone, 404, 'удалённый курс — 404');

  // ── 5. Фильтрация и пагинация ───────────────────────────────────
  section('5. Фильтрация и пагинация');

  const page1 = await api('/api/courses?page=1&limit=2&sort=-price');
  expectStatus(page1, 200, 'GET /api/courses?page=1&limit=2&sort=-price');
  note(`  meta: ${short(page1.data?.meta)}`);
  note(`  titles: ${short((page1.data?.data || []).map((c) => c.title))}`);

  const page2 = await api('/api/courses?page=2&limit=2&sort=-price');
  expectStatus(page2, 200, 'вторая страница той же выборки');
  note(`  meta: ${short(page2.data?.meta)}`);

  const filtered = await api('/api/courses?category=backend&level=intermediate');
  expectStatus(filtered, 200, 'фильтр по категории и уровню', `total=${filtered.data?.meta?.total}`);

  const searched = await api('/api/courses?search=React');
  expectStatus(searched, 200, 'поиск по названию', short((searched.data?.data || []).map((c) => c.title)));

  const priceRange = await api('/api/courses?minPrice=2000&maxPrice=5000&sort=price');
  expectStatus(priceRange, 200, 'фильтр по диапазону цены + сортировка');
  note(`  ${short((priceRange.data?.data || []).map((c) => ({ title: c.title, price: c.price })))}`);

  const badLimit = await api('/api/courses?limit=0');
  expectStatus(badLimit, 400, 'невалидный limit — 400');

  // id берём из ответа, а не числом: после повторного seed они сдвигаются.
  const seedCourseId = page1.data?.data?.[0]?.id ?? (await api('/api/courses?limit=1')).data?.data?.[0]?.id;
  if (seedCourseId) {
    const lessonsFiltered = await api(`/api/courses/${seedCourseId}/lessons?type=video&limit=2`);
    expectStatus(lessonsFiltered, 200, 'фильтр уроков по типу', `total=${lessonsFiltered.data?.meta?.total}`);
  } else {
    bad('фильтр уроков по типу', 'не нашёл ни одного курса — запусти npm run seed');
  }

  // ── 6. Записи на курсы ──────────────────────────────────────────
  section('6. Записи на курсы (связь many-to-many)');

  // Опубликованный и черновой курсы ищем через API — id после повторного seed другие.
  const publishedList = await api('/api/courses?status=published&limit=5');
  const publishedId = (publishedList.data?.data || []).find((c) => c.instructorId !== undefined)?.id;

  const draftList = await api('/api/courses?status=draft&limit=5', { token: TOKEN });
  const draftId = (draftList.data?.data || [])[0]?.id;

  const enroll = await api('/api/enrollments', {
    method: 'POST',
    token: FRESH_STUDENT,
    body: { courseId: publishedId },
  });
  expectStatus(enroll, 201, 'новый студент записывается на курс', `courseId=${publishedId}, id=${enroll.data?.data?.id}`);

  const enrollAgain = await api('/api/enrollments', {
    method: 'POST',
    token: FRESH_STUDENT,
    body: { courseId: publishedId },
  });
  expectStatus(enrollAgain, 409, 'повторная запись на тот же курс — 409 (уникальный индекс)');

  if (draftId) {
    const draftEnroll = await api('/api/enrollments', {
      method: 'POST',
      token: FRESH_STUDENT,
      body: { courseId: draftId },
    });
    expectStatus(draftEnroll, 400, 'запись на черновик — 400');
  } else {
    bad('запись на черновик', 'не нашёл черновой курс — запусти npm run seed');
  }

  const myEnrollments = await api('/api/enrollments?status=active', { token: FRESH_STUDENT });
  expectStatus(myEnrollments, 200, 'GET /api/enrollments?status=active', `total=${myEnrollments.data?.meta?.total}`);

  const enrollId = enroll.data?.data?.id;
  if (enrollId) {
    const progress = await api(`/api/enrollments/${enrollId}`, {
      method: 'PATCH',
      token: FRESH_STUDENT,
      body: { progress: 60 },
    });
    expectStatus(progress, 200, 'PATCH прогресса обучения', `progress=${progress.data?.data?.progress}`);

    const foreignProgress = await api(`/api/enrollments/${enrollId}`, {
      method: 'PATCH',
      token: TOKEN,
      body: { progress: 100 },
    });
    expectStatus(foreignProgress, 403, 'чужая запись: инструктор не меняет прогресс — 403');

    const delEnroll = await api(`/api/enrollments/${enrollId}`, { method: 'DELETE', token: FRESH_STUDENT });
    expectStatus(delEnroll, 204, 'отмена записи студентом');
  }

  // ── Итог ────────────────────────────────────────────────────────
  section('Итог');
  console.log(`${c.green}  пройдено: ${passed}${c.reset}   ${failed ? c.red : c.dim}провалено: ${failed}${c.reset}`);
  if (failed > 0) {
    console.log(`${c.yellow}  Если провалы касаются данных — выполни npm run seed${c.reset}`);
    process.exitCode = 1;
  } else {
    console.log(`\n${c.bold}Дальше:${c.reset}`);
    note('  1. Открыть в браузере Swagger и нажать Authorize — ' + `${BASE_URL}/api/docs`);
    note('  2. Показать тесты: npm test');
    note('  3. Показать Docker: docker compose up --build -d');
  }
  console.log('');
}

main()
  .catch((err) => {
    console.error(`${c.red}Ошибка демонстрации:${c.reset}`, err);
    process.exitCode = 1;
  })
  .finally(() => {
    if (ownedServer) {
      note('  гашу сервер, который поднял сам');
      stopServer();
    }
    // Даём процессу закрыть сокеты и выйти.
    setTimeout(() => process.exit(failed > 0 ? 1 : 0), 400);
  });
