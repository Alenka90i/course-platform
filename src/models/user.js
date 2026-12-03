const { DataTypes, Model } = require('sequelize');
const bcrypt = require('bcryptjs');
const { sequelize } = require('../config/database');
const config = require('../config/env');

const ROLES = ['student', 'instructor', 'admin'];

class User extends Model {
  async validatePassword(plain) {
    return bcrypt.compare(plain, this.passwordHash);
  }

  toJSON() {
    const values = { ...this.get() };
    delete values.passwordHash;
    delete values.refreshTokenHash;
    return values;
  }

  get isAdmin() {
    return this.role === 'admin';
  }
}

User.init(
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    email: {
      type: DataTypes.STRING(160),
      allowNull: false,
      unique: true,
      validate: { isEmail: { msg: 'Некорректный email' } },
    },
    passwordHash: { type: DataTypes.STRING, allowNull: false },
    name: { type: DataTypes.STRING(120), allowNull: false },
    role: {
      type: DataTypes.ENUM(...ROLES),
      allowNull: false,
      defaultValue: 'student',
    },
    refreshTokenHash: { type: DataTypes.STRING, allowNull: true },
  },
  {
    sequelize,
    modelName: 'User',
    tableName: 'users',
    indexes: [{ unique: true, fields: ['email'] }],
    hooks: {
      beforeValidate: (user) => {
        if (typeof user.email === 'string') user.email = user.email.trim().toLowerCase();
      },
    },
  }
);

User.ROLES = ROLES;
User.hashPassword = (plain) => bcrypt.hash(plain, config.bcryptRounds);

module.exports = { User, ROLES };
