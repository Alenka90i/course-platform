const config = require('../config/env');

const baseUrl = process.env.PUBLIC_URL || `http://localhost:${config.port}`;

const bearer = [{ bearerAuth: [] }];

const errorResponse = (description) => ({
  description,
  content: {
    'application/json': {
      schema: { $ref: '#/components/schemas/Error' },
    },
  },
});

const paginationParams = [
  { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 }, description: 'Номер страницы' },
  {
    name: 'limit',
    in: 'query',
    schema: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
    description: 'Размер страницы (максимум 100)',
  },
];

const spec = {
  openapi: '3.0.3',
  info: {
    title: 'Course Platform API',
    version: '1.0.0',
    description: [
      'REST API платформы онлайн-курсов.',
      '',
      '**Модели:** User, Course, Lesson, Enrollment (4 связанные таблицы).',
      '',
      '**Роли:**',
      '- `student` — видит опубликованные курсы, записывается на них, ведёт свой прогресс;',
      '- `instructor` — всё как student + создаёт курсы и уроки;',
      '- `admin` — полный доступ, управление ролями, статистика.',
      '',
      '**Быстрый старт:** `POST /api/auth/register` → скопируйте `accessToken` → кнопка **Authorize** → вставьте токен.',
      '',
      'Тестовые аккаунты после `npm run seed`: `admin@example.com / Admin12345`, `instructor@example.com / Instructor12345`, `student@example.com / Student12345`.',
    ].join('\n'),
  },
  servers: [{ url: baseUrl, description: 'Текущий сервер' }],
  tags: [
    { name: 'Auth', description: 'Регистрация, вход, токены, профиль, управление ролями' },
    { name: 'Courses', description: 'CRUD курсов, фильтрация, пагинация, публикация' },
    { name: 'Lessons', description: 'CRUD уроков внутри курса' },
    { name: 'Enrollments', description: 'Запись на курсы и прогресс студента' },
    { name: 'System', description: 'Служебные маршруты' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      Error: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              status: { type: 'integer', example: 400 },
              message: { type: 'string', example: 'Ошибка валидации данных' },
              details: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    field: { type: 'string', example: 'body.email' },
                    message: { type: 'string', example: 'Некорректный email' },
                  },
                },
              },
            },
          },
        },
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 1 },
          email: { type: 'string', format: 'email', example: 'student@example.com' },
          name: { type: 'string', example: 'Иван Студентов' },
          role: { type: 'string', enum: ['student', 'instructor', 'admin'], example: 'student' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      UserPublic: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 3 },
          name: { type: 'string', example: 'Пётр Преподавателев' },
          email: { type: 'string', format: 'email' },
          role: { type: 'string', enum: ['student', 'instructor', 'admin'] },
        },
      },
      Course: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 1 },
          title: { type: 'string', example: 'Backend на Node.js' },
          description: { type: 'string', nullable: true, example: 'Express, Sequelize, JWT, тесты' },
          category: { type: 'string', example: 'backend' },
          level: { type: 'string', enum: ['beginner', 'intermediate', 'advanced'], example: 'intermediate' },
          price: { type: 'number', example: 4900 },
          status: { type: 'string', enum: ['draft', 'published', 'archived'], example: 'published' },
          instructorId: { type: 'integer', example: 2 },
          instructor: { $ref: '#/components/schemas/UserPublic' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      CourseWithLessons: {
        allOf: [
          { $ref: '#/components/schemas/Course' },
          {
            type: 'object',
            properties: {
              lessons: { type: 'array', items: { $ref: '#/components/schemas/Lesson' } },
            },
          },
        ],
      },
      Lesson: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 4 },
          courseId: { type: 'integer', example: 1 },
          title: { type: 'string', example: 'Мидлвары и обработка ошибок' },
          content: { type: 'string', nullable: true, example: 'Текст урока или ссылка на видео' },
          type: { type: 'string', enum: ['video', 'text', 'quiz'], example: 'video' },
          durationMinutes: { type: 'integer', example: 25 },
          position: { type: 'integer', example: 2 },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      Enrollment: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 1 },
          studentId: { type: 'integer', example: 3 },
          courseId: { type: 'integer', example: 1 },
          status: { type: 'string', enum: ['active', 'completed', 'cancelled'], example: 'active' },
          progress: { type: 'integer', minimum: 0, maximum: 100, example: 40 },
          course: { $ref: '#/components/schemas/Course' },
          student: { $ref: '#/components/schemas/UserPublic' },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
      AuthResponse: {
        type: 'object',
        properties: {
          user: { $ref: '#/components/schemas/User' },
          accessToken: { type: 'string', example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' },
          refreshToken: { type: 'string', example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' },
        },
      },
      PaginationMeta: {
        type: 'object',
        properties: {
          total: { type: 'integer', example: 42 },
          page: { type: 'integer', example: 1 },
          limit: { type: 'integer', example: 10 },
          totalPages: { type: 'integer', example: 5 },
          hasNextPage: { type: 'boolean', example: true },
          hasPrevPage: { type: 'boolean', example: false },
        },
      },
      CourseList: {
        type: 'object',
        properties: {
          data: { type: 'array', items: { $ref: '#/components/schemas/Course' } },
          meta: { $ref: '#/components/schemas/PaginationMeta' },
        },
      },
      LessonList: {
        type: 'object',
        properties: {
          data: { type: 'array', items: { $ref: '#/components/schemas/Lesson' } },
          meta: { $ref: '#/components/schemas/PaginationMeta' },
        },
      },
      EnrollmentList: {
        type: 'object',
        properties: {
          data: { type: 'array', items: { $ref: '#/components/schemas/Enrollment' } },
          meta: { $ref: '#/components/schemas/PaginationMeta' },
        },
      },
      RegisterRequest: {
        type: 'object',
        required: ['email', 'password', 'name'],
        properties: {
          email: { type: 'string', format: 'email', example: 'newuser@example.com' },
          password: { type: 'string', minLength: 8, example: 'StrongPass123' },
          name: { type: 'string', example: 'Новый Пользователь' },
          role: { type: 'string', enum: ['student', 'instructor'], default: 'student' },
        },
      },
      LoginRequest: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email', example: 'student@example.com' },
          password: { type: 'string', example: 'Student12345' },
        },
      },
      RefreshRequest: {
        type: 'object',
        required: ['refreshToken'],
        properties: { refreshToken: { type: 'string' } },
      },
      CourseRequest: {
        type: 'object',
        required: ['title', 'category'],
        properties: {
          title: { type: 'string', minLength: 3, example: 'Backend на Node.js' },
          description: { type: 'string', example: 'Полный курс по созданию API' },
          category: { type: 'string', example: 'backend' },
          level: { type: 'string', enum: ['beginner', 'intermediate', 'advanced'], default: 'beginner' },
          price: { type: 'number', minimum: 0, example: 4900 },
          status: { type: 'string', enum: ['draft', 'published', 'archived'], default: 'draft' },
        },
      },
      CourseUpdateRequest: {
        type: 'object',
        properties: {
          title: { type: 'string', minLength: 3 },
          description: { type: 'string', nullable: true },
          category: { type: 'string' },
          level: { type: 'string', enum: ['beginner', 'intermediate', 'advanced'] },
          price: { type: 'number', minimum: 0 },
          status: { type: 'string', enum: ['draft', 'published', 'archived'] },
        },
      },
      LessonRequest: {
        type: 'object',
        required: ['title'],
        properties: {
          title: { type: 'string', minLength: 3, example: 'Введение в Express' },
          content: { type: 'string', example: 'Разбираем маршрутизацию и мидлвары' },
          type: { type: 'string', enum: ['video', 'text', 'quiz'], default: 'text' },
          durationMinutes: { type: 'integer', minimum: 0, example: 20 },
          position: { type: 'integer', minimum: 1, example: 1 },
        },
      },
      EnrollmentRequest: {
        type: 'object',
        required: ['courseId'],
        properties: { courseId: { type: 'integer', example: 1 } },
      },
      EnrollmentUpdateRequest: {
        type: 'object',
        properties: {
          status: { type: 'string', enum: ['active', 'completed', 'cancelled'] },
          progress: { type: 'integer', minimum: 0, maximum: 100, example: 60 },
        },
      },
    },
  },
  paths: {
    '/api/health': {
      get: {
        tags: ['System'],
        summary: 'Проверка живости сервиса',
        security: [],
        responses: {
          200: {
            description: 'Сервис работает',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: { type: 'string', example: 'ok' },
                    uptime: { type: 'number', example: 123.45 },
                    env: { type: 'string', example: 'production' },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Регистрация пользователя',
        description: 'Создаёт пользователя и сразу возвращает пару access/refresh токенов. Роль `admin` через регистрацию недоступна.',
        security: [],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/RegisterRequest' } } },
        },
        responses: {
          201: {
            description: 'Пользователь создан',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/AuthResponse' } } },
          },
          400: errorResponse('Ошибка валидации'),
          409: errorResponse('Email уже занят'),
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Вход по email и паролю',
        security: [],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/LoginRequest' } } },
        },
        responses: {
          200: {
            description: 'Успешный вход',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/AuthResponse' } } },
          },
          400: errorResponse('Ошибка валидации'),
          401: errorResponse('Неверный email или пароль'),
        },
      },
    },
    '/api/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Обновление пары токенов по refresh-токену',
        description: 'Refresh-токен одноразовый: после обновления старый становится недействительным (rotation).',
        security: [],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/RefreshRequest' } } },
        },
        responses: {
          200: {
            description: 'Новая пара токенов',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/AuthResponse' } } },
          },
          401: errorResponse('Refresh-токен недействителен или отозван'),
        },
      },
    },
    '/api/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Выход из системы (отзыв refresh-токена)',
        security: bearer,
        responses: {
          200: {
            description: 'Токен отозван',
            content: {
              'application/json': {
                schema: { type: 'object', properties: { message: { type: 'string' } } },
              },
            },
          },
          401: errorResponse('Требуется аутентификация'),
        },
      },
    },
    '/api/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Текущий пользователь',
        security: bearer,
        responses: {
          200: {
            description: 'Профиль',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: { data: { $ref: '#/components/schemas/User' } },
                },
              },
            },
          },
          401: errorResponse('Требуется аутентификация'),
        },
      },
      patch: {
        tags: ['Auth'],
        summary: 'Обновление своего профиля',
        security: bearer,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { name: { type: 'string', example: 'Новое Имя' }, email: { type: 'string', format: 'email' } },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Обновлённый профиль',
            content: {
              'application/json': { schema: { type: 'object', properties: { data: { $ref: '#/components/schemas/User' } } } },
            },
          },
          400: errorResponse('Ошибка валидации'),
          409: errorResponse('Email занят'),
        },
      },
    },
    '/api/auth/users': {
      get: {
        tags: ['Auth'],
        summary: 'Список пользователей (только admin)',
        security: bearer,
        parameters: [
          ...paginationParams,
          { name: 'role', in: 'query', schema: { type: 'string', enum: ['student', 'instructor', 'admin'] } },
          { name: 'search', in: 'query', schema: { type: 'string' }, description: 'Поиск по email и имени' },
        ],
        responses: {
          200: {
            description: 'Список пользователей',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: { type: 'array', items: { $ref: '#/components/schemas/User' } },
                    meta: { $ref: '#/components/schemas/PaginationMeta' },
                  },
                },
              },
            },
          },
          401: errorResponse('Требуется аутентификация'),
          403: errorResponse('Только для администратора'),
        },
      },
    },
    '/api/auth/users/{id}/role': {
      patch: {
        tags: ['Auth'],
        summary: 'Смена роли пользователя (только admin)',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['role'],
                properties: { role: { type: 'string', enum: ['student', 'instructor', 'admin'] } },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Роль обновлена',
            content: {
              'application/json': { schema: { type: 'object', properties: { data: { $ref: '#/components/schemas/User' } } } },
            },
          },
          400: errorResponse('Нельзя менять собственную роль'),
          403: errorResponse('Только для администратора'),
          404: errorResponse('Пользователь не найден'),
        },
      },
    },
    '/api/courses': {
      get: {
        tags: ['Courses'],
        summary: 'Список курсов с фильтрацией и пагинацией',
        description: 'Гость и студент видят только `published`. Инструктор дополнительно видит свои черновики, админ — все курсы.',
        security: [],
        parameters: [
          ...paginationParams,
          { name: 'search', in: 'query', schema: { type: 'string' }, description: 'Поиск по названию и описанию' },
          { name: 'category', in: 'query', schema: { type: 'string', example: 'backend' } },
          { name: 'level', in: 'query', schema: { type: 'string', enum: ['beginner', 'intermediate', 'advanced'] } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['draft', 'published', 'archived'] } },
          { name: 'instructorId', in: 'query', schema: { type: 'integer' } },
          { name: 'minPrice', in: 'query', schema: { type: 'number', minimum: 0 } },
          { name: 'maxPrice', in: 'query', schema: { type: 'number', minimum: 0 } },
          {
            name: 'sort',
            in: 'query',
            schema: { type: 'string', enum: ['createdAt', '-createdAt', 'price', '-price', 'title', '-title'] },
          },
        ],
        responses: {
          200: {
            description: 'Страница курсов',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/CourseList' } } },
          },
          400: errorResponse('Некорректные параметры'),
          403: errorResponse('Нет прав на запрошенный статус'),
        },
      },
      post: {
        tags: ['Courses'],
        summary: 'Создание курса (instructor, admin)',
        description: 'Курс создаётся в статусе `draft`, публикуется отдельным запросом `PATCH /api/courses/{id}/publish`.',
        security: bearer,
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/CourseRequest' } } },
        },
        responses: {
          201: {
            description: 'Курс создан',
            content: {
              'application/json': { schema: { type: 'object', properties: { data: { $ref: '#/components/schemas/Course' } } } },
            },
          },
          400: errorResponse('Ошибка валидации'),
          401: errorResponse('Требуется аутентификация'),
          403: errorResponse('Создавать курсы могут instructor и admin'),
        },
      },
    },
    '/api/courses/{id}': {
      get: {
        tags: ['Courses'],
        summary: 'Курс по id с уроками',
        security: [],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: {
            description: 'Курс',
            content: {
              'application/json': {
                schema: { type: 'object', properties: { data: { $ref: '#/components/schemas/CourseWithLessons' } } },
              },
            },
          },
          403: errorResponse('Курс не опубликован'),
          404: errorResponse('Курс не найден'),
        },
      },
      put: {
        tags: ['Courses'],
        summary: 'Обновление курса (владелец или admin)',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/CourseUpdateRequest' } } },
        },
        responses: {
          200: {
            description: 'Курс обновлён',
            content: {
              'application/json': { schema: { type: 'object', properties: { data: { $ref: '#/components/schemas/Course' } } } },
            },
          },
          400: errorResponse('Ошибка валидации'),
          401: errorResponse('Требуется аутентификация'),
          403: errorResponse('Не владелец ресурса'),
          404: errorResponse('Курс не найден'),
        },
      },
      delete: {
        tags: ['Courses'],
        summary: 'Удаление курса (владелец или admin)',
        description: 'Каскадно удаляет уроки и записи на курс.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          204: { description: 'Курс удалён' },
          401: errorResponse('Требуется аутентификация'),
          403: errorResponse('Не владелец ресурса'),
          404: errorResponse('Курс не найден'),
        },
      },
    },
    '/api/courses/{id}/publish': {
      patch: {
        tags: ['Courses'],
        summary: 'Публикация курса (владелец или admin)',
        description: 'Курс без уроков опубликовать нельзя.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: {
            description: 'Курс опубликован',
            content: {
              'application/json': { schema: { type: 'object', properties: { data: { $ref: '#/components/schemas/Course' } } } },
            },
          },
          400: errorResponse('В курсе нет уроков'),
          403: errorResponse('Не владелец ресурса'),
          404: errorResponse('Курс не найден'),
        },
      },
    },
    '/api/courses/{id}/students': {
      get: {
        tags: ['Courses'],
        summary: 'Студенты курса (автор курса или admin)',
        security: bearer,
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
          ...paginationParams,
        ],
        responses: {
          200: {
            description: 'Список записей на курс',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/EnrollmentList' } } },
          },
          403: errorResponse('Только автор курса'),
          404: errorResponse('Курс не найден'),
        },
      },
    },
    '/api/courses/{courseId}/lessons': {
      get: {
        tags: ['Lessons'],
        summary: 'Уроки курса с фильтрацией и пагинацией',
        security: [],
        parameters: [
          { name: 'courseId', in: 'path', required: true, schema: { type: 'integer' } },
          ...paginationParams,
          { name: 'type', in: 'query', schema: { type: 'string', enum: ['video', 'text', 'quiz'] } },
          { name: 'search', in: 'query', schema: { type: 'string' }, description: 'Поиск по названию урока' },
          { name: 'sort', in: 'query', schema: { type: 'string', enum: ['position', '-position', 'createdAt', '-createdAt'] } },
        ],
        responses: {
          200: {
            description: 'Страница уроков',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/LessonList' } } },
          },
          403: errorResponse('Курс не опубликован'),
          404: errorResponse('Курс не найден'),
        },
      },
      post: {
        tags: ['Lessons'],
        summary: 'Добавление урока в курс (владелец курса или admin)',
        security: bearer,
        parameters: [{ name: 'courseId', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/LessonRequest' } } },
        },
        responses: {
          201: {
            description: 'Урок создан',
            content: {
              'application/json': { schema: { type: 'object', properties: { data: { $ref: '#/components/schemas/Lesson' } } } },
            },
          },
          400: errorResponse('Ошибка валидации'),
          403: errorResponse('Не владелец курса'),
          404: errorResponse('Курс не найден'),
        },
      },
    },
    '/api/lessons/{id}': {
      get: {
        tags: ['Lessons'],
        summary: 'Урок по id',
        security: [],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: {
            description: 'Урок',
            content: {
              'application/json': { schema: { type: 'object', properties: { data: { $ref: '#/components/schemas/Lesson' } } } },
            },
          },
          403: errorResponse('Курс не опубликован'),
          404: errorResponse('Урок не найден'),
        },
      },
      put: {
        tags: ['Lessons'],
        summary: 'Обновление урока (владелец курса или admin)',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/LessonRequest' } } },
        },
        responses: {
          200: {
            description: 'Урок обновлён',
            content: {
              'application/json': { schema: { type: 'object', properties: { data: { $ref: '#/components/schemas/Lesson' } } } },
            },
          },
          400: errorResponse('Ошибка валидации'),
          403: errorResponse('Не владелец ресурса'),
          404: errorResponse('Урок не найден'),
        },
      },
      delete: {
        tags: ['Lessons'],
        summary: 'Удаление урока (владелец курса или admin)',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          204: { description: 'Урок удалён' },
          403: errorResponse('Не владелец ресурса'),
          404: errorResponse('Урок не найден'),
        },
      },
    },
    '/api/enrollments': {
      get: {
        tags: ['Enrollments'],
        summary: 'Записи на курсы (свои для студента, все для admin)',
        security: bearer,
        parameters: [
          ...paginationParams,
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['active', 'completed', 'cancelled'] } },
          { name: 'courseId', in: 'query', schema: { type: 'integer' } },
          { name: 'sort', in: 'query', schema: { type: 'string', enum: ['createdAt', '-createdAt', 'progress', '-progress'] } },
        ],
        responses: {
          200: {
            description: 'Страница записей',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/EnrollmentList' } } },
          },
          401: errorResponse('Требуется аутентификация'),
        },
      },
      post: {
        tags: ['Enrollments'],
        summary: 'Записаться на курс',
        security: bearer,
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/EnrollmentRequest' } } },
        },
        responses: {
          201: {
            description: 'Запись создана',
            content: {
              'application/json': { schema: { type: 'object', properties: { data: { $ref: '#/components/schemas/Enrollment' } } } },
            },
          },
          400: errorResponse('Курс не опубликован или это собственный курс'),
          404: errorResponse('Курс не найден'),
          409: errorResponse('Вы уже записаны на этот курс'),
        },
      },
    },
    '/api/enrollments/{id}': {
      patch: {
        tags: ['Enrollments'],
        summary: 'Обновить свою запись или прогресс',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/EnrollmentUpdateRequest' } } },
        },
        responses: {
          200: {
            description: 'Запись обновлена',
            content: {
              'application/json': { schema: { type: 'object', properties: { data: { $ref: '#/components/schemas/Enrollment' } } } },
            },
          },
          403: errorResponse('Чужая запись'),
          404: errorResponse('Запись не найдена'),
        },
      },
      delete: {
        tags: ['Enrollments'],
        summary: 'Отменить запись на курс',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          204: { description: 'Запись удалена' },
          403: errorResponse('Чужая запись'),
          404: errorResponse('Запись не найдена'),
        },
      },
    },
    '/api/enrollments/stats': {
      get: {
        tags: ['Enrollments'],
        summary: 'Статистика записей по статусам (только admin)',
        security: bearer,
        responses: {
          200: {
            description: 'Агрегаты',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          status: { type: 'string', example: 'active' },
                          count: { type: 'integer', example: 12 },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          403: errorResponse('Только для администратора'),
        },
      },
    },
  },
};

module.exports = spec;
