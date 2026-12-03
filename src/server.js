const app = require('./app');
const config = require('./config/env');
const { sequelize } = require('./models');

/**
 * База в docker-compose поднимается первой, но при холодном старте успевает
 * отдать соединение не сразу. Несколько ретраев убирают ложные падения.
 */
async function connectWithRetry(attempts = 10, delayMs = 2000) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await sequelize.authenticate();
      return;
    } catch (err) {
      if (attempt === attempts) throw err;
      console.warn(
        `[db] попытка ${attempt}/${attempts} не удалась (${err.message}), повтор через ${delayMs} мс`
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

async function start() {
  try {
    await connectWithRetry();
    // sync() вместо миграций — для учебного проекта достаточно;
    // в production он безопасен при появлении новых колонок через alter, но лучше миграции.
    await sequelize.sync();
    console.log(`[db] подключение установлено (${sequelize.getDialect()})`);

    const server = app.listen(config.port, '0.0.0.0', () => {
      console.log(`[server] http://localhost:${config.port}`);
      console.log(`[server] Swagger UI: http://localhost:${config.port}/api/docs`);
      console.log(`[server] окружение: ${config.env}`);
    });

    const shutdown = async (signal) => {
      console.log(`[server] получен ${signal}, завершаю работу`);
      server.close(async () => {
        await sequelize.close();
        process.exit(0);
      });
      setTimeout(() => process.exit(1), 10000).unref();
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (err) {
    console.error('[server] не удалось запустить приложение', err);
    process.exit(1);
  }
}

start();
