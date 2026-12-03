const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

const COURSE_LEVELS = ['beginner', 'intermediate', 'advanced'];
const COURSE_STATUSES = ['draft', 'published', 'archived'];

class Course extends Model {}

Course.init(
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    title: {
      type: DataTypes.STRING(200),
      allowNull: false,
      validate: { len: { args: [3, 200], msg: 'Название должно быть от 3 до 200 символов' } },
    },
    description: { type: DataTypes.TEXT, allowNull: true },
    category: {
      type: DataTypes.STRING(60),
      allowNull: false,
      validate: { notEmpty: { msg: 'Категория обязательна' } },
    },
    level: {
      type: DataTypes.ENUM(...COURSE_LEVELS),
      allowNull: false,
      defaultValue: 'beginner',
    },
    price: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 0,
      validate: { min: { args: [0], msg: 'Цена не может быть отрицательной' } },
      get() {
        const raw = this.getDataValue('price');
        return raw === null || raw === undefined ? 0 : Number(raw);
      },
    },
    status: {
      type: DataTypes.ENUM(...COURSE_STATUSES),
      allowNull: false,
      defaultValue: 'draft',
    },
    instructorId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'instructor_id',
    },
  },
  {
    sequelize,
    modelName: 'Course',
    tableName: 'courses',
    indexes: [
      { fields: ['instructor_id'] },
      { fields: ['status'] },
      { fields: ['category'] },
    ],
  }
);

Course.LEVELS = COURSE_LEVELS;
Course.STATUSES = COURSE_STATUSES;

module.exports = { Course, COURSE_LEVELS, COURSE_STATUSES };
