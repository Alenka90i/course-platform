const { sequelize } = require('../config/database');
const { User } = require('./user');
const { Course } = require('./course');
const { Lesson } = require('./lesson');
const { Enrollment } = require('./enrollment');

// 4 модели и 3 связи:
// User 1—N Course   (инструктор создаёт курсы)
// Course 1—N Lesson  (курс состоит из уроков)
// User N—N Course через Enrollment (студент записывается на курс)
User.hasMany(Course, { foreignKey: 'instructorId', as: 'courses', onDelete: 'CASCADE' });
Course.belongsTo(User, { foreignKey: 'instructorId', as: 'instructor' });

Course.hasMany(Lesson, { foreignKey: 'courseId', as: 'lessons', onDelete: 'CASCADE' });
Lesson.belongsTo(Course, { foreignKey: 'courseId', as: 'course' });

User.hasMany(Enrollment, { foreignKey: 'studentId', as: 'enrollments', onDelete: 'CASCADE' });
Enrollment.belongsTo(User, { foreignKey: 'studentId', as: 'student' });

Course.hasMany(Enrollment, { foreignKey: 'courseId', as: 'enrollments', onDelete: 'CASCADE' });
Enrollment.belongsTo(Course, { foreignKey: 'courseId', as: 'course' });

User.belongsToMany(Course, {
  through: Enrollment,
  foreignKey: 'studentId',
  otherKey: 'courseId',
  as: 'enrolledCourses',
});
Course.belongsToMany(User, {
  through: Enrollment,
  foreignKey: 'courseId',
  otherKey: 'studentId',
  as: 'students',
});

module.exports = { sequelize, User, Course, Lesson, Enrollment };
