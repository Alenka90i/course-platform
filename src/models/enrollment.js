const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

const ENROLLMENT_STATUSES = ['active', 'completed', 'cancelled'];

class Enrollment extends Model {}

Enrollment.init(
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    studentId: { type: DataTypes.INTEGER, allowNull: false, field: 'student_id' },
    courseId: { type: DataTypes.INTEGER, allowNull: false, field: 'course_id' },
    status: {
      type: DataTypes.ENUM(...ENROLLMENT_STATUSES),
      allowNull: false,
      defaultValue: 'active',
    },
    progress: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      validate: { min: { args: [0], msg: 'Прогресс не может быть меньше 0' }, max: { args: [100], msg: 'Прогресс не может быть больше 100' } },
    },
  },
  {
    sequelize,
    modelName: 'Enrollment',
    tableName: 'enrollments',
    indexes: [
      { unique: true, fields: ['student_id', 'course_id'] },
      { fields: ['course_id'] },
    ],
  }
);

Enrollment.STATUSES = ENROLLMENT_STATUSES;

module.exports = { Enrollment, ENROLLMENT_STATUSES };
