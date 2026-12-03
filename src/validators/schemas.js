const { z } = require('zod');
const { ROLES } = require('../models/user');
const { COURSE_LEVELS, COURSE_STATUSES } = require('../models/course');
const { LESSON_TYPES } = require('../models/lesson');
const { ENROLLMENT_STATUSES } = require('../models/enrollment');

const idParam = z.object({
  id: z.coerce.number().int().positive({ message: 'id должен быть положительным числом' }),
});

const registerSchema = z.object({
  email: z.string().email({ message: 'Некорректный email' }).max(160),
  password: z
    .string()
    .min(8, { message: 'Пароль должен содержать минимум 8 символов' })
    .max(72, { message: 'Пароль не длиннее 72 символов' }),
  name: z.string().trim().min(2, { message: 'Имя должно быть от 2 символов' }).max(120),
  role: z.enum(['student', 'instructor']).optional(),
});

const loginSchema = z.object({
  email: z.string().email({ message: 'Некорректный email' }),
  password: z.string().min(1, { message: 'Пароль обязателен' }),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(10, { message: 'refreshToken обязателен' }),
});

const updateMeSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    email: z.string().email().max(160).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'Нужно передать хотя бы одно поле' });

const changeRoleSchema = z.object({
  role: z.enum(ROLES, { message: `Роль должна быть одной из: ${ROLES.join(', ')}` }),
});

const courseBodySchema = z.object({
  title: z.string().trim().min(3, { message: 'Название от 3 символов' }).max(200),
  description: z.string().max(5000).optional().nullable(),
  category: z.string().trim().min(2, { message: 'Категория обязательна' }).max(60),
  level: z.enum(COURSE_LEVELS).optional(),
  price: z.coerce.number().min(0, { message: 'Цена не может быть отрицательной' }).optional(),
  status: z.enum(COURSE_STATUSES).optional(),
});

const courseUpdateSchema = courseBodySchema.partial().refine((d) => Object.keys(d).length > 0, {
  message: 'Нужно передать хотя бы одно поле',
});

const courseQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  search: z.string().trim().max(200).optional(),
  category: z.string().trim().max(60).optional(),
  level: z.enum(COURSE_LEVELS).optional(),
  status: z.enum(COURSE_STATUSES).optional(),
  instructorId: z.coerce.number().int().positive().optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  sort: z.enum(['createdAt', '-createdAt', 'price', '-price', 'title', '-title']).optional(),
});

const lessonBodySchema = z.object({
  title: z.string().trim().min(3, { message: 'Название урока от 3 символов' }).max(200),
  content: z.string().max(20000).optional().nullable(),
  type: z.enum(LESSON_TYPES).optional(),
  durationMinutes: z.coerce.number().int().min(0).max(1000).optional(),
  position: z.coerce.number().int().min(1).max(1000).optional(),
});

const lessonUpdateSchema = lessonBodySchema.partial().refine((d) => Object.keys(d).length > 0, {
  message: 'Нужно передать хотя бы одно поле',
});

const lessonQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  type: z.enum(LESSON_TYPES).optional(),
  search: z.string().trim().max(200).optional(),
  sort: z.enum(['position', '-position', 'createdAt', '-createdAt']).optional(),
});

const enrollmentBodySchema = z.object({
  courseId: z.coerce.number().int().positive({ message: 'courseId обязателен' }),
});

const enrollmentUpdateSchema = z
  .object({
    status: z.enum(ENROLLMENT_STATUSES).optional(),
    progress: z.coerce
      .number()
      .int()
      .min(0, { message: 'Прогресс от 0' })
      .max(100, { message: 'Прогресс до 100' })
      .optional(),
  })
  .refine((d) => Object.keys(d).length > 0, { message: 'Нужно передать хотя бы одно поле' });

const enrollmentQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  status: z.enum(ENROLLMENT_STATUSES).optional(),
  courseId: z.coerce.number().int().positive().optional(),
  sort: z.enum(['createdAt', '-createdAt', 'progress', '-progress']).optional(),
});

const courseIdParam = z.object({
  courseId: z.coerce.number().int().positive({ message: 'courseId должен быть положительным числом' }),
});

module.exports = {
  idParam,
  courseIdParam,
  registerSchema,
  loginSchema,
  refreshSchema,
  updateMeSchema,
  changeRoleSchema,
  courseBodySchema,
  courseUpdateSchema,
  courseQuerySchema,
  lessonBodySchema,
  lessonUpdateSchema,
  lessonQuerySchema,
  enrollmentBodySchema,
  enrollmentUpdateSchema,
  enrollmentQuerySchema,
};
