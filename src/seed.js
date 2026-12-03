/**
 * Наполнение базы демо-данными: 3 пользователя (по одному на каждую роль),
 * курсы разного статуса, уроки и записи на курсы.
 *
 * Запуск: npm run seed   (переменная FORCE=1 удалит существующие данные)
 */
const { sequelize, User, Course, Lesson, Enrollment } = require('./models');

async function connectWithRetry(attempts = 10, delayMs = 2000) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await sequelize.authenticate();
      return;
    } catch (err) {
      if (attempt === attempts) throw err;
      console.warn(`[seed] база не готова (${err.message}), повтор через ${delayMs} мс`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

async function seed() {
  await connectWithRetry();

  if (process.env.FORCE === '1') {
    await sequelize.sync({ force: true });
    console.log('[seed] таблицы пересозданы (FORCE=1)');
  } else {
    await sequelize.sync();
  }

  const existing = await User.count();
  if (existing > 0 && process.env.FORCE !== '1') {
    console.log('[seed] данные уже есть, выхожу. Для перезаписи: FORCE=1 npm run seed');
    return;
  }

  const [admin, instructor, student] = await Promise.all([
    User.create({
      email: 'admin@example.com',
      passwordHash: await User.hashPassword('Admin12345'),
      name: 'Анна Админова',
      role: 'admin',
    }),
    User.create({
      email: 'instructor@example.com',
      passwordHash: await User.hashPassword('Instructor12345'),
      name: 'Пётр Преподавателев',
      role: 'instructor',
    }),
    User.create({
      email: 'student@example.com',
      passwordHash: await User.hashPassword('Student12345'),
      name: 'Иван Студентов',
      role: 'student',
    }),
  ]);

  const backend = await Course.create({
    title: 'Backend на Node.js: от API до деплоя',
    description: 'Express, Sequelize, JWT, тесты и Docker. Практический курс.',
    category: 'backend',
    level: 'intermediate',
    price: 4900,
    status: 'published',
    instructorId: instructor.id,
  });

  const frontend = await Course.create({
    title: 'React с нуля',
    description: 'Компоненты, хуки, роутинг и работа с API.',
    category: 'frontend',
    level: 'beginner',
    price: 2900,
    status: 'published',
    instructorId: instructor.id,
  });

  const draft = await Course.create({
    title: 'Базы данных: проектирование схем',
    description: 'Нормализация, индексы, транзакции. Черновик.',
    category: 'database',
    level: 'advanced',
    price: 5900,
    status: 'draft',
    instructorId: instructor.id,
  });

  await Lesson.bulkCreate([
    { courseId: backend.id, title: 'Введение в Express', type: 'text', durationMinutes: 15, position: 1 },
    { courseId: backend.id, title: 'Маршрутизация и контроллеры', type: 'video', durationMinutes: 25, position: 2 },
    { courseId: backend.id, title: 'Мидлвары и обработка ошибок', type: 'video', durationMinutes: 20, position: 3 },
    { courseId: backend.id, title: 'Проверка знаний: мидлвары', type: 'quiz', durationMinutes: 10, position: 4 },
    { courseId: frontend.id, title: 'JSX и первый компонент', type: 'text', durationMinutes: 18, position: 1 },
    { courseId: frontend.id, title: 'Состояние и хуки', type: 'video', durationMinutes: 30, position: 2 },
    { courseId: draft.id, title: 'Нормальные формы', type: 'text', durationMinutes: 22, position: 1 },
  ]);

  await Enrollment.bulkCreate([
    { studentId: student.id, courseId: backend.id, status: 'active', progress: 40 },
    { studentId: student.id, courseId: frontend.id, status: 'completed', progress: 100 },
  ]);

  console.log('[seed] готово. Аккаунты:');
  console.log('  admin@example.com / Admin12345');
  console.log('  instructor@example.com / Instructor12345');
  console.log('  student@example.com / Student12345');
}

seed()
  .catch((err) => {
    console.error('[seed] ошибка', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await sequelize.close();
  });
