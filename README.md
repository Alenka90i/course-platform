# Course Platform API

REST API платформы онлайн-курсов: инструкторы создают курсы и уроки, студенты записываются на курсы и ведут прогресс, администратор управляет пользователями и ролями.

**Стек:** Node.js 20, Express 4, Sequelize 6 (PostgreSQL / SQLite), JWT (access + refresh), Zod, Swagger UI, Jest + Supertest, Docker Compose.

- Swagger UI: `/api/docs`
- OpenAPI JSON: `/api/docs.json`
- Health-check: `/api/health`

---

## Предметная область и модель данных

Четыре связанные таблицы:

| Модель | Назначение | Ключевые поля |
| --- | --- | --- |
| `User` | пользователь системы, три роли | `email`, `passwordHash`, `name`, `role`, `refreshTokenHash` |
| `Course` | курс, принадлежит инструктору | `title`, `description`, `category`, `level`, `price`, `status`, `instructorId` |
| `Lesson` | урок внутри курса | `courseId`, `title`, `content`, `type`, `durationMinutes`, `position` |
| `Enrollment` | запись студента на курс | `studentId`, `courseId`, `status`, `progress` |

Связи:

```
User (instructor) 1 ─── N Course        один инструктор — много курсов
Course 1 ─── N Lesson                   курс состоит из уроков (каскадное удаление)
User N ─── N Course  через Enrollment   студенты записываются на курсы
                                        уникальный индекс (student_id, course_id)
```

`Enrollment` — не просто связь, а самостоятельная сущность со статусом и прогрессом, поэтому у неё есть собственный CRUD.

## Роли и права

| Действие | guest | student | instructor | admin |
| --- | --- | --- | --- | --- |
| Список и карточка опубликованного курса | ✅ | ✅ | ✅ | ✅ |
| Свои черновики | — | — | ✅ | все |
| Создание курса / урока | — | — | ✅ | ✅ |
| Изменение и удаление курса | — | — | только своего | любой |
| Запись на курс, свой прогресс | — | ✅ | ✅ | ✅ |
| Список пользователей, смена роли, статистика | — | — | — | ✅ |

Проверка владельца ресурса реализована в `src/middleware/ownership.js` (`loadOwnedCourse`, `loadOwnedLesson`) — чужой курс нельзя изменить или удалить, чужую запись на курс нельзя тронуть.

## Запуск

### Быстрый старт (2 команды)

```bash
npm install
npm run demo
```

`npm run demo` сам заполнит базу, поднимет сервер, прогонит все 9 пунктов защиты (47 проверок) и погасит сервер. `.env` не обязателен — в development используются дефолтные секреты.

### Вариант 1 — локально (SQLite, без Docker)

```bash
npm install
npm run seed              # демо-данные и тестовые аккаунты (один раз)
npm start                 # или npm run dev — с автоперезагрузкой
```

Сервер: <http://localhost:3000>, Swagger: <http://localhost:3000/api/docs>

`npm run demo` во втором терминале — тот же сценарий, что на защите, с проверками и галочками.

### Вариант 2 — docker compose (PostgreSQL + API)

```bash
cp .env.example .env
docker compose up --build
docker compose exec api node src/seed.js    # опционально: демо-данные
```

API: <http://localhost:3000/api/docs>. База — Postgres в томе `pgdata`, данные сохраняются между перезапусками.

Если контейнер API перезапускается — смотри логи: `docker compose logs api`. Приложение ждёт базу до 20 секунд (ретраи при старте), а `depends_on: service_healthy` не пускает его раньше готовности Postgres.

Полная остановка с удалением данных:

```bash
docker compose down -v
```

### Тесты

```bash
npm test
```

Тесты работают на SQLite in-memory, внешняя БД не нужна. 59 тестов, 6 файлов: аутентификация, курсы, уроки, записи и права, документация, конфигурация (SSL).

### Тестовые аккаунты после `npm run seed`

| Роль | Email | Пароль |
| --- | --- | --- |
| admin | `admin@example.com` | `Admin12345` |
| instructor | `instructor@example.com` | `Instructor12345` |
| student | `student@example.com` | `Student12345` |

## Переменные окружения

| Переменная | Описание | По умолчанию |
| --- | --- | --- |
| `PORT` | порт приложения | `3000` |
| `NODE_ENV` | `development` / `production` / `test` | `development` |
| `DATABASE_URL` | строка подключения к Postgres, если задана — SQLite не используется | — |
| `DB_STORAGE` | путь к файлу SQLite | `./data/database.sqlite` |
| `DB_SSL` | SSL для Postgres: `auto` / `true` / `false` | `auto` — только для внешних хостов |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | секреты токенов, **обязательны в production** | dev-значения |
| `JWT_ACCESS_TTL` / `JWT_REFRESH_TTL` | время жизни токенов | `15m` / `7d` |
| `PUBLIC_URL` | публичный адрес, подставляется в Swagger как `servers` | `http://localhost:3000` |

При `NODE_ENV=production` приложение не стартует с дефолтными секретами — это защита от деплоя «как есть».

### Про `DB_SSL` — важный момент

Локальный Postgres и сервер БД внутри `docker-compose` **не поддерживают SSL**, а managed-Postgres у хостера (Railway, Render, Neon) — **требует** его. Поэтому по умолчанию `DB_SSL=auto`: SSL включается только для внешних доменов и выключается для `db`, `localhost`, `*.internal`, `dpg-xxxx`. Хостерам внешний адрес не нужен — там всё определится само. Если хочется зафиксировать поведение, поставь `DB_SSL=true` или `DB_SSL=false`.

Это не теория: без такого разделения `docker compose up` падал с `The server does not support SSL connections`. Поведение закреплено тестами в `tests/config.test.js`.

## Эндпоинты

### Auth

| Метод | Путь | Доступ | Описание |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | все | регистрация, роль `student` или `instructor`, возвращает пару токенов |
| POST | `/api/auth/login` | все | вход, возвращает пару токенов |
| POST | `/api/auth/refresh` | все | обновление пары по refresh-токену (rotation: старый становится недействительным) |
| POST | `/api/auth/logout` | авторизованные | отзыв refresh-токена |
| GET | `/api/auth/me` | авторизованные | текущий пользователь |
| PATCH | `/api/auth/me` | авторизованные | изменение имени и email |
| GET | `/api/auth/users` | admin | список пользователей: `?page&limit&role&search` |
| PATCH | `/api/auth/users/{id}/role` | admin | смена роли пользователя |

### Courses

| Метод | Путь | Доступ | Описание |
| --- | --- | --- | --- |
| GET | `/api/courses` | все | список с фильтрами и пагинацией |
| GET | `/api/courses/{id}` | все (черновик — владелец/admin) | курс с уроками |
| POST | `/api/courses` | instructor, admin | создание курса (в статусе `draft`) |
| PUT | `/api/courses/{id}` | владелец, admin | обновление |
| PATCH | `/api/courses/{id}/publish` | владелец, admin | публикация (нужен хотя бы один урок) |
| DELETE | `/api/courses/{id}` | владелец, admin | удаление (каскадно уроки и записи) |
| GET | `/api/courses/{id}/students` | владелец, admin | кто записан на курс |

Параметры списка курсов:

`page`, `limit` (до 100), `search` (название и описание), `category`, `level` (`beginner|intermediate|advanced`), `status` (`draft|published|archived`), `instructorId`, `minPrice`, `maxPrice`, `sort` (`createdAt|-createdAt|price|-price|title|-title`).

### Lessons

| Метод | Путь | Доступ | Описание |
| --- | --- | --- | --- |
| GET | `/api/courses/{courseId}/lessons` | все (для опубликованного) | уроки курса: `?page&limit&type&search&sort` |
| POST | `/api/courses/{courseId}/lessons` | владелец курса, admin | добавление урока |
| GET | `/api/lessons/{id}` | все (для опубликованного) | урок по id |
| PUT | `/api/lessons/{id}` | владелец курса, admin | обновление |
| DELETE | `/api/lessons/{id}` | владелец курса, admin | удаление |

### Enrollments

| Метод | Путь | Доступ | Описание |
| --- | --- | --- | --- |
| GET | `/api/enrollments` | авторизованные | студент — свои, admin — все: `?page&limit&status&courseId&sort` |
| POST | `/api/enrollments` | авторизованные | записаться на опубликованный курс |
| PATCH | `/api/enrollments/{id}` | владелец записи, admin | статус и прогресс (0–100) |
| DELETE | `/api/enrollments/{id}` | владелец записи, admin | отменить запись |
| GET | `/api/enrollments/stats` | admin | количество записей по статусам |

### Формат ответов

Список:

```json
{
  "data": [{ "id": 1, "title": "Backend на Node.js" }],
  "meta": { "total": 12, "page": 1, "limit": 10, "totalPages": 2, "hasNextPage": true, "hasPrevPage": false }
}
```

Ошибка:

```json
{
  "error": {
    "status": 400,
    "message": "Ошибка валидации данных",
    "details": [{ "field": "body.email", "message": "Некорректный email" }]
  }
}
```

Коды: `400` валидация, `401` нет/протух токен, `403` нет прав или не владелец, `404` не найдено, `409` конфликт (email занят, повторная запись), `429` слишком много запросов.

## Аутентификация

1. `POST /api/auth/register` или `POST /api/auth/login` → `{ user, accessToken, refreshToken }`.
2. Защищённые запросы: заголовок `Authorization: Bearer <accessToken>`.
3. Через 15 минут access-токен истекает → `POST /api/auth/refresh` с `{ "refreshToken": "..." }` → новая пара.
4. Refresh-токен одноразовый: в БД хранится sha256-хэш, при обновлении он заменяется, при logout — затирается.

В Swagger: нажмите **Authorize**, вставьте `accessToken` (без слова `Bearer` — UI добавит сам).

## Структура проекта

```
src/
  app.js                  сборка Express-приложения
  server.js               запуск, sync схемы, graceful shutdown
  seed.js                 демо-данные
  config/                 env и подключение к БД
  models/                 User, Course, Lesson, Enrollment + связи
  controllers/            логика эндпоинтов
  routes/                 маршруты и привязка middleware
  middleware/             auth, ownership, validate, errorHandler, rateLimit
  validators/             zod-схемы запросов
  utils/                  ApiError, токены, пагинация, поиск
  docs/swagger.js         OpenAPI 3.0 спецификация
tests/                    Jest + Supertest
Dockerfile, docker-compose.yml
```

## Деплой на Railway (рекомендуется)

1. Запушьте проект в GitHub.
2. В Railway: **New Project → Deploy from GitHub repo**.
3. Добавьте **PostgreSQL** через *New → Database → PostgreSQL*. Railway создаст переменную `DATABASE_URL`.
4. В сервисе приложения (Settings → Variables) задайте:
   - `NODE_ENV=production`
   - `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` — случайные строки по 32+ символа (`openssl rand -hex 32`)
   - `PUBLIC_URL=https://<ваш-домен>.up.railway.app`
5. Railway сам определит `Dockerfile`. Если деплой идёт из Nixpacks, укажите Start Command: `node src/server.js`.
6. После первого деплоя выполните seed (Settings → *Run command* или Railway CLI):
   `railway run node src/seed.js`, либо зарегистрируйте админа вручную и повысьте роль в консоли Postgres.
7. Проверьте `https://<домен>/api/health` и `/api/docs`.

### Render

**New → Web Service → ваш репозиторий**, Environment: `Docker`. Добавьте **PostgreSQL** (New → PostgreSQL) и переменные из списка выше (`DATABASE_URL` подставится как Internal Database URL). Health Check Path: `/api/health`.

### VPS (Docker Compose)

```bash
git clone <repo> && cd course-platform
cp .env.example .env    # замените JWT-секреты
docker compose up -d --build
docker compose exec api node src/seed.js
```

Перед контейнером поставьте nginx/Caddy с HTTPS на порт 3000, либо откройте порт напрямую. В `PUBLIC_URL` укажите ваш домен.

## Проверка по чек-листу задания

| Требование | Где смотреть |
| --- | --- |
| 3+ связанных модели | `src/models/` — User, Course, Lesson, Enrollment + связи в `models/index.js` |
| Полный CRUD для двух ресурсов | курсы и уроки (плюс записи на курсы) |
| Фильтрация и пагинация | `GET /api/courses`, `/lessons`, `/enrollments`, `/auth/users` |
| Регистрация, логин, access/refresh | `src/controllers/auth.controller.js`, `src/utils/tokens.js` |
| Две+ роли с разными правами | `requireRole` в `middleware/auth.js`, таблица ролей выше |
| Проверка владельца | `middleware/ownership.js` |
| 8+ тестов Jest + Supertest | `tests/`, 59 тестов, `npm test` |
| Swagger по `/api/docs` с параметрами и ответами | `src/docs/swagger.js` |
| Схемы в `components/schemas` | 20 схем: User, Course, Lesson, Enrollment, Error, тела запросов, списки с `meta` |
| README с описанием, запуском, эндпоинтами | этот файл |
| Docker Compose | `Dockerfile`, `docker-compose.yml` (Postgres + API) |
| Публичный URL | раздел «Деплой» |
