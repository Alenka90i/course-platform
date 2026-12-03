const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

const LESSON_TYPES = ['video', 'text', 'quiz'];

class Lesson extends Model {}

Lesson.init(
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    courseId: { type: DataTypes.INTEGER, allowNull: false, field: 'course_id' },
    title: {
      type: DataTypes.STRING(200),
      allowNull: false,
      validate: { len: { args: [3, 200], msg: 'Название урока должно быть от 3 до 200 символов' } },
    },
    content: { type: DataTypes.TEXT, allowNull: true },
    type: {
      type: DataTypes.ENUM(...LESSON_TYPES),
      allowNull: false,
      defaultValue: 'text',
    },
    durationMinutes: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'duration_minutes',
      validate: { min: { args: [0], msg: 'Длительность не может быть отрицательной' } },
    },
    position: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
      validate: { min: { args: [1], msg: 'Позиция начинается с 1' } },
    },
  },
  {
    sequelize,
    modelName: 'Lesson',
    tableName: 'lessons',
    indexes: [{ fields: ['course_id'] }],
  }
);

Lesson.TYPES = LESSON_TYPES;

module.exports = { Lesson, LESSON_TYPES };
