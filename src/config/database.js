const fs = require('fs');
const path = require('path');
const { Sequelize } = require('sequelize');
const config = require('./env');
const { shouldUseSsl } = require('../utils/dbSsl');

let sequelize;

if (config.db.url) {
  // Railway/Render/VPS: единая строка подключения к Postgres.
  const useSsl = shouldUseSsl(config.db.url);

  sequelize = new Sequelize(config.db.url, {
    dialect: 'postgres',
    logging: config.db.logging ? console.log : false,
    // Managed-Postgres выдаёт сертификат, подписанный своим CA,
    // поэтому проверку цепочки отключаем — соединение при этом остаётся шифрованным.
    dialectOptions: useSsl ? { ssl: { require: true, rejectUnauthorized: false } } : {},
    define: { underscored: true },
  });

  if (config.db.logging) {
    console.log(`[db] postgres, ssl: ${useSsl ? 'включён' : 'выключен'}`);
  }
} else {
  const storage = config.isTest ? ':memory:' : config.db.storage;
  if (storage !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(storage)), { recursive: true });
  }
  sequelize = new Sequelize({
    dialect: 'sqlite',
    storage,
    logging: config.db.logging ? console.log : false,
    define: { underscored: true },
  });
}

module.exports = { sequelize };
