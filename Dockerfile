# Stage 1: Build Admin SPA + Core API monorepo
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/
COPY apps/admin/package.json ./apps/admin/
COPY apps/web/package.json ./apps/web/

RUN npm ci

COPY tsconfig.base.json ./
COPY packages ./packages
COPY apps/admin ./apps/admin
COPY apps/api ./apps/api

RUN npm run build:admin && npm run build:api && \
  find /app/apps/api/build /app/apps/admin/dist -type f -name '*.map' -delete

# Stage 2: Minimal hardened non-root production runtime (Unified API + Admin SPA)
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080
ENV SERVE_ADMIN_STATIC=true

COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/
COPY apps/admin/package.json ./apps/admin/
COPY apps/web/package.json ./apps/web/

RUN npm ci --omit=dev --workspace=@kore-base/api && npm cache clean --force

COPY --from=builder --chown=node:node /app/apps/api/build ./apps/api/build
COPY --from=builder --chown=node:node /app/apps/api/src/db/postgres-schema.sql ./apps/api/src/db/postgres-schema.sql
COPY --from=builder --chown=node:node /app/apps/admin/dist ./apps/admin/dist

RUN mkdir -p /app/.data/uploads && \
  find /app/apps/api/build /app/apps/admin/dist -type f -name '*.map' -delete && \
  chown -R node:node /app

USER node

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD sh -c 'wget -qO- "http://127.0.0.1:${API_PORT:-${PORT:-8080}}/healthz" >/dev/null || exit 1'

CMD ["node", "apps/api/build/server.js"]
