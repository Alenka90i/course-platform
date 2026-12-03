const { Course, Lesson } = require('../models');
const { ApiError } = require('../utils/ApiError');

/**
 * Проверка владельца ресурса: менять курс может только его инструктор или админ.
 * Курс кладётся в req.course, чтобы контроллер не делал повторный запрос.
 */
async function loadOwnedCourse(req, res, next) {
  try {
    const course = await Course.findByPk(req.params.id || req.params.courseId);
    if (!course) throw ApiError.notFound('Курс не найден');

    const isOwner = course.instructorId === req.user.id;
    if (!isOwner && !req.user.isAdmin) {
      throw ApiError.forbidden('Изменять курс может только его автор или администратор');
    }

    req.course = course;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Просто загружает урок с курсом (без проверки прав) — для чтения опубликованных курсов.
 */
async function loadLesson(req, res, next) {
  try {
    const lesson = await Lesson.findByPk(req.params.id, {
      include: [{ model: Course, as: 'course' }],
    });
    if (!lesson) throw ApiError.notFound('Урок не найден');

    const isOwner = req.user && (lesson.course.instructorId === req.user.id || req.user.isAdmin);
    if (lesson.course.status !== 'published' && !isOwner) {
      throw ApiError.forbidden('Курс не опубликован');
    }

    req.lesson = lesson;
    req.course = lesson.course;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Урок принадлежит курсу, а курс — инструктору. Проверяем всю цепочку владения.
 */
async function loadOwnedLesson(req, res, next) {
  try {
    const lesson = await Lesson.findByPk(req.params.id, {
      include: [{ model: Course, as: 'course' }],
    });
    if (!lesson) throw ApiError.notFound('Урок не найден');

    const isOwner = lesson.course.instructorId === req.user.id;
    if (!isOwner && !req.user.isAdmin) {
      throw ApiError.forbidden('Управлять уроками может только автор курса или администратор');
    }

    req.lesson = lesson;
    req.course = lesson.course;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Проверка «своей» записи на курс: студент видит и меняет только свои enrollment.
 */
function isSelfOrAdmin(req, studentId) {
  return req.user.id === studentId || req.user.isAdmin;
}

module.exports = { loadOwnedCourse, loadLesson, loadOwnedLesson, isSelfOrAdmin };
