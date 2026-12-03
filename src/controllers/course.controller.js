const { Op } = require('sequelize');
const { Course, Lesson, User, Enrollment } = require('../models');
const { ApiError } = require('../utils/ApiError');
const { buildPaginatedResponse, getPagination } = require('../utils/pagination');
const { contains } = require('../utils/search');

const instructorInclude = {
  model: User,
  as: 'instructor',
  attributes: ['id', 'name', 'email', 'role'],
};

/**
 * Гость и студент видят только published-курсы.
 * Инструктор видит свои курсы в любом статусе, админ — все.
 */
function buildVisibilityFilter(user) {
  if (!user) return { status: 'published' };
  if (user.isAdmin) return {};
  if (user.role === 'instructor') {
    return { [Op.or]: [{ status: 'published' }, { instructorId: user.id }] };
  }
  return { status: 'published' };
}

function buildCourseFilters(query, user) {
  const where = { ...buildVisibilityFilter(user) };

  if (query.search) {
    const search = {
      [Op.or]: [{ title: contains(query.search) }, { description: contains(query.search) }],
    };
    // Объединяем с фильтром видимости через AND, чтобы инструктор не увидел чужие черновики.
    where[Op.and] = [search];
  }
  if (query.category) where.category = query.category;
  if (query.level) where.level = query.level;
  if (query.instructorId) where.instructorId = query.instructorId;

  // status явно запрошенным фильтром не должен давать доступ к чужим черновикам.
  if (query.status) {
    const allowedStatuses = user?.isAdmin
      ? Course.STATUSES
      : user?.role === 'instructor'
        ? Course.STATUSES
        : ['published'];
    if (!allowedStatuses.includes(query.status)) {
      throw ApiError.forbidden('Нет прав на просмотр курсов с таким статусом');
    }
    if (user?.role === 'instructor' && query.status !== 'published') {
      where[Op.and] = [...(where[Op.and] || []), { instructorId: user.id }];
    } else {
      where.status = query.status;
    }
  }

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    const price = {};
    if (query.minPrice !== undefined) price[Op.gte] = query.minPrice;
    if (query.maxPrice !== undefined) price[Op.lte] = query.maxPrice;
    where.price = price;
  }

  return where;
}

function buildOrder(sort) {
  const map = {
    createdAt: ['createdAt', 'ASC'],
    '-createdAt': ['createdAt', 'DESC'],
    price: ['price', 'ASC'],
    '-price': ['price', 'DESC'],
    title: ['title', 'ASC'],
    '-title': ['title', 'DESC'],
  };
  return map[sort] ? [map[sort]] : [['createdAt', 'DESC']];
}

// GET /api/courses — публичный список: поиск, фильтры, пагинация, сортировка
async function listCourses(req, res, next) {
  try {
    const query = req.validated?.query || {};
    const { page, limit, offset } = getPagination(query);

    if (query.minPrice !== undefined && query.maxPrice !== undefined && query.minPrice > query.maxPrice) {
      throw ApiError.badRequest('minPrice не может быть больше maxPrice');
    }

    const { rows, count } = await Course.findAndCountAll({
      where: buildCourseFilters(query, req.user),
      include: [instructorInclude],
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

// GET /api/courses/:id — карточка курса с уроками
async function getCourse(req, res, next) {
  try {
    const course = await Course.findByPk(req.params.id, {
      include: [
        instructorInclude,
        { model: Lesson, as: 'lessons', attributes: ['id', 'title', 'type', 'durationMinutes', 'position'] },
      ],
      order: [[{ model: Lesson, as: 'lessons' }, 'position', 'ASC']],
    });

    if (!course) throw ApiError.notFound('Курс не найден');

    const isOwner = req.user && (course.instructorId === req.user.id || req.user.isAdmin);
    if (course.status !== 'published' && !isOwner) {
      throw ApiError.forbidden('Курс не опубликован');
    }

    res.json({ data: course });
  } catch (err) {
    next(err);
  }
}

// POST /api/courses — только instructor и admin
async function createCourse(req, res, next) {
  try {
    const data = req.validated.body;
    const course = await Course.create({
      ...data,
      instructorId: req.user.id,
      // Инструктор не может создать курс сразу published: сначала черновик.
      status: data.status === 'published' && req.user.isAdmin ? 'published' : 'draft',
    });

    const withInstructor = await Course.findByPk(course.id, { include: [instructorInclude] });
    res.status(201).json({ data: withInstructor });
  } catch (err) {
    next(err);
  }
}

// PUT /api/courses/:id — владелец или админ (проверено в loadOwnedCourse)
async function updateCourse(req, res, next) {
  try {
    await req.course.update(req.validated.body);
    const course = await Course.findByPk(req.course.id, { include: [instructorInclude] });
    res.json({ data: course });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/courses/:id/publish — публикация, доступна владельцу
async function publishCourse(req, res, next) {
  try {
    if (!req.course.lessons) {
      const lessonsCount = await Lesson.count({ where: { courseId: req.course.id } });
      if (lessonsCount === 0) {
        throw ApiError.badRequest('Нельзя опубликовать курс без уроков');
      }
    }
    await req.course.update({ status: 'published' });
    res.json({ data: req.course });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/courses/:id — владелец или админ, каскадно удаляет уроки и записи
async function deleteCourse(req, res, next) {
  try {
    await req.course.destroy();
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

// GET /api/courses/:id/students — владелец курса или админ: кто записан
async function listCourseStudents(req, res, next) {
  try {
    const course = await Course.findByPk(req.params.id);
    if (!course) throw ApiError.notFound('Курс не найден');

    if (course.instructorId !== req.user.id && !req.user.isAdmin) {
      throw ApiError.forbidden('Список студентов доступен только автору курса');
    }

    const { page, limit, offset } = getPagination(req.query);
    const { rows, count } = await Enrollment.findAndCountAll({
      where: { courseId: course.id },
      include: [{ model: User, as: 'student', attributes: ['id', 'name', 'email'] }],
      order: [['createdAt', 'DESC']],
      limit,
      offset,
    });

    res.json(buildPaginatedResponse({ rows, count, page, limit }));
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listCourses,
  getCourse,
  createCourse,
  updateCourse,
  publishCourse,
  deleteCourse,
  listCourseStudents,
};
