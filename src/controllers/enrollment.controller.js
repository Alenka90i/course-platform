const { Enrollment, Course, User } = require('../models');
const { ApiError } = require('../utils/ApiError');
const { buildPaginatedResponse, getPagination } = require('../utils/pagination');

const courseInclude = {
  model: Course,
  as: 'course',
  attributes: ['id', 'title', 'category', 'level', 'price', 'status'],
};

function buildOrder(sort) {
  const map = {
    createdAt: ['createdAt', 'ASC'],
    '-createdAt': ['createdAt', 'DESC'],
    progress: ['progress', 'ASC'],
    '-progress': ['progress', 'DESC'],
  };
  return map[sort] ? [map[sort]] : [['createdAt', 'DESC']];
}

// GET /api/enrollments — студент видит свои записи, админ — все
async function listEnrollments(req, res, next) {
  try {
    const query = req.validated?.query || {};
    const { page, limit, offset } = getPagination(query);
    const where = {};

    if (!req.user.isAdmin) {
      where.studentId = req.user.id;
    } else if (req.query.studentId) {
      where.studentId = Number(req.query.studentId);
    }

    if (query.status) where.status = query.status;
    if (query.courseId) where.courseId = query.courseId;

    const { rows, count } = await Enrollment.findAndCountAll({
      where,
      include: [
        courseInclude,
        { model: User, as: 'student', attributes: ['id', 'name', 'email'] },
      ],
      order: buildOrder(query.sort),
      limit,
      offset,
      distinct: true,
    });

    res.json(buildPaginatedResponse({ rows, count, page, limit }));
  } catch (err) {
    next(err);
  }
}

// POST /api/enrollments — запись на опубликованный курс
async function createEnrollment(req, res, next) {
  try {
    const { courseId } = req.validated.body;

    const course = await Course.findByPk(courseId);
    if (!course) throw ApiError.notFound('Курс не найден');
    if (course.status !== 'published') throw ApiError.badRequest('Записаться можно только на опубликованный курс');
    if (course.instructorId === req.user.id) throw ApiError.badRequest('Нельзя записаться на собственный курс');

    const existing = await Enrollment.findOne({ where: { studentId: req.user.id, courseId } });
    if (existing) throw ApiError.conflict('Вы уже записаны на этот курс');

    const enrollment = await Enrollment.create({ studentId: req.user.id, courseId });
    const full = await Enrollment.findByPk(enrollment.id, { include: [courseInclude] });
    res.status(201).json({ data: full });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/enrollments/:id — студент меняет статус/прогресс только своей записи
async function updateEnrollment(req, res, next) {
  try {
    const enrollment = await Enrollment.findByPk(req.params.id);
    if (!enrollment) throw ApiError.notFound('Запись на курс не найдена');

    const isOwner = enrollment.studentId === req.user.id;
    if (!isOwner && !req.user.isAdmin) {
      throw ApiError.forbidden('Можно изменять только собственную запись на курс');
    }

    const data = req.validated.body;
    if (data.status === 'completed' && data.progress === undefined) data.progress = 100;

    await enrollment.update(data);
    res.json({ data: enrollment });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/enrollments/:id — отмена записи владельцем или админом
async function deleteEnrollment(req, res, next) {
  try {
    const enrollment = await Enrollment.findByPk(req.params.id);
    if (!enrollment) throw ApiError.notFound('Запись на курс не найдена');

    const isOwner = enrollment.studentId === req.user.id;
    if (!isOwner && !req.user.isAdmin) {
      throw ApiError.forbidden('Можно отменить только собственную запись на курс');
    }

    await enrollment.destroy();
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

// GET /api/enrollments/stats — агрегаты для админа
async function enrollmentStats(req, res, next) {
  try {
    const rows = await Enrollment.findAll({
      attributes: ['status', [Enrollment.sequelize.fn('COUNT', Enrollment.sequelize.col('id')), 'count']],
      group: ['status'],
      raw: true,
    });
    res.json({ data: rows.map((r) => ({ status: r.status, count: Number(r.count) })) });
  } catch (err) {
    next(err);
  }
}

module.exports = { listEnrollments, createEnrollment, updateEnrollment, deleteEnrollment, enrollmentStats };
