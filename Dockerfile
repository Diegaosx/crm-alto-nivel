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

RUN npm run build:admin && npm run build:api

# Stage 2: Minimal production runtime (Unified API + Admin SPA)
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

COPY --from=builder /app/apps/api/build ./apps/api/build
COPY --from=builder /app/apps/api/src/db/postgres-schema.sql ./apps/api/src/db/postgres-schema.sql
COPY --from=builder /app/apps/admin/dist ./apps/admin/dist

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-8080}/healthz" || exit 1

CMD ["node", "apps/api/build/server.js"]
