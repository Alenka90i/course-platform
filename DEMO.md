# Шпаргалка на защиту

Порядок показа совпадает с пунктами задания — можно идти сверху вниз.

## Самый быстрый способ

```bash
npm install
npm run demo
```

Всё остальное скрипт сделает сам: заполнит базу демо-данными, поднимет сервер, пройдёт и напечатает все 9 пунктов защиты (47 проверок) и погасит сервер. Ничего дополнительно запускать не нужно.

Если сервер уже поднят (`npm start` в другом терминале) — демо подключится к нему и не будет его выключать.

Для задеплоенного API:

```bash
BASE_URL=https://твой-адрес.up.railway.app npm run demo
```

## Ручной режим (curl)

Команды ниже — тот же сценарий вручную. Выполняются из папки проекта.

**Важно для Windows:** в PowerShell `curl` — это псевдоним `Invoke-WebRequest`, а `jq` не установлен, поэтому команды с `jq` не сработают как есть. Используй `npm run demo` или вкладку Swagger в браузере.

```bash
npm run seed          # демо-данные: 3 роли, 3 курса, 7 уроков, 2 записи
npm start             # http://localhost:3000
```

Открыть в браузере: <http://localhost:3000/api/docs>

## 1. Структура БД и связи

Показать `src/models/index.js` и таблицу моделей из README. Можно вывести схему из живой базы:

```bash
sqlite3 data/database.sqlite ".tables"
sqlite3 data/database.sqlite ".schema enrollments"
```

Ожидаемо: таблицы `users`, `courses`, `lessons`, `enrollments`; у `enrollments` уникальный индекс `(student_id, course_id)` и внешние ключи `ON DELETE CASCADE`.

Если `sqlite3` не установлен (в Windows его обычно нет) — показать файл `src/models/index.js` с описанием связей. Работает на любой машине.

## 2. Регистрация и авторизация

```bash
# регистрация
curl -s -X POST localhost:3000/api/auth/register -H 'Content-Type: application/json' \
  -d '{"email":"demo@example.com","password":"Password123","name":"Демо Студент"}' | jq

# логин инструктора, токен в переменную
TOKEN=$(curl -s -X POST localhost:3000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"instructor@example.com","password":"Instructor12345"}' | jq -r .accessToken)

# профиль по токену
curl -s localhost:3000/api/auth/me -H "Authorization: Bearer $TOKEN" | jq

# без токена — 401
curl -s -o /dev/null -w "%{http_code}\n" localhost:3000/api/auth/me
```

Показать в ответе `accessToken` и `refreshToken`, сказать про TTL 15m/7d и rotation refresh-токена.

## 3. Роли и владение ресурсом

```bash
STUDENT=$(curl -s -X POST localhost:3000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"student@example.com","password":"Student12345"}' | jq -r .accessToken)

INSTRUCTOR2=$(curl -s -X POST localhost:3000/api/auth/register -H 'Content-Type: application/json' \
  -d '{"email":"other@example.com","password":"Password123","name":"Другой Инструктор","role":"instructor"}' | jq -r .accessToken)

# студент пытается создать курс -> 403
curl -s -X POST localhost:3000/api/courses -H "Authorization: Bearer $STUDENT" -H 'Content-Type: application/json' \
  -d '{"title":"Хочу курс","category":"test"}' | jq

# другой инструктор пытается изменить курс №1 -> 403 «только его автор или администратор»
curl -s -X PUT localhost:3000/api/courses/1 -H "Authorization: Bearer $INSTRUCTOR2" -H 'Content-Type: application/json' \
  -d '{"title":"Взлом"}' | jq

# владелец меняет свой курс -> 200
curl -s -X PUT localhost:3000/api/courses/1 -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"price": 5500}' | jq '.data | {id, title, price}'
```

## 4. CRUD

```bash
# создание (курс получает status=draft)
NEW=$(curl -s -X POST localhost:3000/api/courses -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Демо-курс","description":"Создан на защите","category":"demo","level":"beginner","price":1000}')
echo $NEW | jq '.data | {id, status}'
ID=$(echo $NEW | jq -r .data.id)

# урок в курсе
curl -s -X POST localhost:3000/api/courses/$ID/lessons -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"title":"Первый урок","type":"video","durationMinutes":20}' | jq '.data | {id, position}'

# публикация (без урока была бы 400)
curl -s -X PATCH localhost:3000/api/courses/$ID/publish -H "Authorization: Bearer $TOKEN" | jq '.data.status'

# чтение
curl -s localhost:3000/api/courses/$ID | jq '.data | {title, status, lessons: (.lessons | length)}'

# удаление
curl -s -o /dev/null -w "%{http_code}\n" -X DELETE localhost:3000/api/courses/$ID -H "Authorization: Bearer $TOKEN"
```

## 5. Фильтрация и пагинация

```bash
curl -s "localhost:3000/api/courses?page=1&limit=2&sort=-price" | jq '{meta, titles: [.data[].title]}'
curl -s "localhost:3000/api/courses?category=backend&level=intermediate" | jq '.meta.total'
curl -s "localhost:3000/api/courses?search=React" | jq '[.data[].title]'
curl -s "localhost:3000/api/courses?minPrice=2000&maxPrice=5000&sort=price" | jq '[.data[] | {title, price}]'
curl -s "localhost:3000/api/courses/1/lessons?type=video&limit=2" | jq '{meta, types: [.data[].type]}'
curl -s "localhost:3000/api/enrollments?status=active" -H "Authorization: Bearer $STUDENT" | jq '.meta'
```

## 6. Swagger

Открыть `/api/docs`, нажать **Authorize**, вставить `accessToken` инструктора, выполнить `POST /api/courses`, затем `GET /api/courses` с параметрами.

## 7. Тесты

```bash
npm test
```

Ожидаемо: `Tests: 59 passed, 59 total`, 6 файлов. Показать один файл, например `tests/courses.test.js` — блоки про 403 и владельца.

## 8. Docker

```bash
docker compose up --build -d
docker compose ps
curl -s localhost:3000/api/health
docker compose logs --tail=20 api
docker compose exec api node src/seed.js
docker compose down
```

Если Docker на машине не запускается — показать `Dockerfile` и `docker-compose.yml` и объяснить устройство: сборочный слой с `npm ci --omit=dev`, запуск от непривилегированного пользователя, healthcheck, Postgres в отдельном сервисе с `depends_on: condition: service_healthy`.

## 9. Публичный API

```bash
curl -s https://<ваш-домен>/api/health
curl -s "https://<ваш-домен>/api/courses?limit=3" | jq
```

В браузере: `https://<ваш-домен>/api/docs` — Swagger по публичному адресу.

## Вопросы, к которым стоит быть готовым

- **Почему access короткий, а refresh длинный?** Access проверяется на каждом запросе без обращения к БД; короткий TTL ограничивает ущерб от утечки. Refresh живёт долго, но хранится в БД хэшем и одноразовый.
- **Почему в БД хэш refresh-токена, а не сам токен?** Утечка БД не даёт готовых токенов; при logout и ротации хэш затирается.
- **Где проверка владельца?** В middleware `loadOwnedCourse` / `loadOwnedLesson`, до контроллера: контроллер получает уже проверенный `req.course`.
- **Почему студент не видит черновики?** Фильтр видимости строится по роли в `buildVisibilityFilter`; для инструктора — `published OR свои`.
- **Что будет при удалении курса?** Каскад: `ON DELETE CASCADE` на уроках и записях.
- **Как обеспечена безопасность?** bcrypt для паролей, helmet, CORS, rate limit на `/api` и отдельно на логин/регистрацию, zod-валидация входных данных, секреты обязательны в production.
- **Что с миграциями?** В учебном проекте `sequelize.sync()`; в реальном проекте — `sequelize-cli` миграции.
