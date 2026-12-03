const { Lesson, Course } = require('../models');
const { ApiError } = require('../utils/ApiError');
const { buildPaginatedResponse, getPagination } = require('../utils/pagination');
const { contains } = require('../utils/search');

function buildOrder(sort) {
  const map = {
    position: ['position', 'ASC'],
    '-position': ['position', 'DESC'],
    createdAt: ['createdAt', 'ASC'],
    '-createdAt': ['createdAt', 'DESC'],
  };
  return map[sort] ? [map[sort]] : [['position', 'ASC']];
}

// GET /api/courses/:courseId/lessons — фильтры по типу и поиску + пагинация
async function listLessons(req, res, next) {
  try {
    const course = await Course.findByPk(req.params.courseId);
    if (!course) throw ApiError.notFound('Курс не найден');

    const isOwner = req.user && (course.instructorId === req.user.id || req.user.isAdmin);
    if (course.status !== 'published' && !isOwner) {
      throw ApiError.forbidden('Курс не опубликован');
    }

    const query = req.validated?.query || {};
    const { page, limit, offset } = getPagination(query);
    const where = { courseId: course.id };

    if (query.type) where.type = query.type;
    if (query.search) where.title = contains(query.search);

    const { rows, count } = await Lesson.findAndCountAll({
      where,
      order: buildOrder(query.sort),
      limit,
      offset,
    });

    res.json(buildPaginatedResponse({ rows, count, page, limit }));
  } catch (err) {
    next(err);
  }
}

async function getLesson(req, res, next) {
  try {
    // req.lesson заполнен middleware loadOwnedLesson (проверка владельца)
    res.json({ data: req.lesson });
  } catch (err) {
    next(err);
  }
}

// POST /api/courses/:courseId/lessons — владелец курса или админ
async function createLesson(req, res, next) {
  try {
    const course = await Course.findByPk(req.params.courseId);
    if (!course) throw ApiError.notFound('Курс не найден');

    if (course.instructorId !== req.user.id && !req.user.isAdmin) {
      throw ApiError.forbidden('Добавлять уроки может только автор курса');
    }

    const data = req.validated.body;
    let position = data.position;
    if (position === undefined) {
      const last = await Lesson.findOne({
        where: { courseId: course.id },
        order: [['position', 'DESC']],
      });
      position = last ? last.position + 1 : 1;
    }

    const lesson = await Lesson.create({ ...data, position, courseId: course.id });
    res.status(201).json({ data: lesson });
  } catch (err) {
    next(err);
  }
}

async function updateLesson(req, res, next) {
  try {
    await req.lesson.update(req.validated.body);
    res.json({ data: req.lesson });
  } catch (err) {
    next(err);
  }
}

async function deleteLesson(req, res, next) {
  try {
    await req.lesson.destroy();
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

module.exports = { listLessons, getLesson, createLesson, updateLesson, deleteLesson };
