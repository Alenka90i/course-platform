const { Router } = require('express');
const courseController = require('../controllers/course.controller');
const lessonController = require('../controllers/lesson.controller');
const { authenticate, optionalAuthenticate, requireRole } = require('../middleware/auth');
const { loadOwnedCourse } = require('../middleware/ownership');
const { validate } = require('../middleware/validate');
const {
  idParam,
  courseIdParam,
  courseBodySchema,
  courseUpdateSchema,
  courseQuerySchema,
  lessonBodySchema,
  lessonUpdateSchema,
  lessonQuerySchema,
} = require('../validators/schemas');

const router = Router();

// Публичные списки: optionalAuthenticate расширяет видимость для инструктора и админа.
router.get('/', optionalAuthenticate, validate({ query: courseQuerySchema }), courseController.listCourses);
router.get('/:id', optionalAuthenticate, validate({ params: idParam }), courseController.getCourse);

// Создавать курсы могут инструкторы и админы
router.post(
  '/',
  authenticate,
  requireRole('instructor', 'admin'),
  validate({ body: courseBodySchema }),
  courseController.createCourse
);

// Изменение/удаление — только владелец курса или админ (loadOwnedCourse)
router.put(
  '/:id',
  authenticate,
  validate({ params: idParam, body: courseUpdateSchema }),
  loadOwnedCourse,
  courseController.updateCourse
);
router.patch(
  '/:id/publish',
  authenticate,
  validate({ params: idParam }),
  loadOwnedCourse,
  courseController.publishCourse
);
router.delete(
  '/:id',
  authenticate,
  validate({ params: idParam }),
  loadOwnedCourse,
  courseController.deleteCourse
);

// Уроки курса: список публичный (для опубликованного курса), запись — владельцу
router.get(
  '/:courseId/lessons',
  optionalAuthenticate,
  validate({ params: courseIdParam, query: lessonQuerySchema }),
  lessonController.listLessons
);
router.post(
  '/:courseId/lessons',
  authenticate,
  requireRole('instructor', 'admin'),
  validate({ params: courseIdParam, body: lessonBodySchema }),
  lessonController.createLesson
);

router.get(
  '/:id/students',
  authenticate,
  validate({ params: idParam }),
  courseController.listCourseStudents
);

module.exports = router;
