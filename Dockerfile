# --- слой с зависимостями ---
FROM node:20-alpine AS deps
WORKDIR /app
COPY package*.json ./
# build-deps нужны только если для sqlite3 нет готового бинарника под musl
RUN apk add --no-cache --virtual .build-deps python3 make g++ \
 && npm ci --omit=dev \
 && apk del .build-deps

# --- рантайм ---
FROM node:20-alpine
ENV NODE_ENV=production

# tini корректно пробрасывает сигналы — контейнер быстро останавливается
RUN apk add --no-cache tini curl && addgroup -S app && adduser -S app -G app

WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package*.json ./
COPY src ./src
# каталог для SQLite на случай запуска без внешней БД
RUN mkdir -p /app/data && chown -R app:app /app

USER app
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3000/api/health || exit 1

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "src/server.js"]
