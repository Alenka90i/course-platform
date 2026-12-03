const { sequelize } = require('../src/models');

// Для тестов используется SQLite in-memory (NODE_ENV=test в npm test),
// поэтому каждый прогон начинается с чистой схемы.
beforeAll(async () => {
  await sequelize.sync({ force: true });
});

afterEach(async () => {
  // Чистим данные между тестами, сохраняя схему.
  const models = Object.values(sequelize.models);
  for (const model of models) {
    await model.destroy({ where: {}, truncate: true, restartIdentity: true });
  }
});

afterAll(async () => {
  await sequelize.close();
});
