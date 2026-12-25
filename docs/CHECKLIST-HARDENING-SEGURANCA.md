# Checklist de Execução — Hardening de Segurança, Isolamento, Rate Limit e Confiabilidade (`SEC-01` a `SEC-08`)

> **Repositório:** `Diegaosx/crm-alto-nivel` (branch `main`)
> **Plano Mestre:** [PLANO_HARDENING_SEGURANCA_CONFIABILIDADE.md](./PLANO_HARDENING_SEGURANCA_CONFIABILIDADE.md)
> **Roadmap JSON:** [ghl-security-hardening-roadmap.json](./ghl-security-hardening-roadmap.json)
> **Política Self-Healing:** Qualquer falha em `SEC-0X` bloqueia `SEC-0(X+1)` e cria sub-etapa automática `SEC-0X.1` (ou remediação final `SEC-09+`) até validação 100% verde (`npm run lint && npm test && npm run build`).

## Tabela de Entregas

| Etapa | Escopo | Status | Tentativas | Commit SHA | Concluído em (UTC) |
| :--- | :--- | :--- | :---: | :--- | :--- |
| `SEC-01` | Guarda Monorepo, `asyncHandler` Express 4 (API+Web), Error Middleware e Shutdown Web | `completed` | 1 | `4e0ea8e` | `2026-12-25T05:35:45Z` |
| `SEC-02` | Impersonation Seguro, Deny-by-Default API Keys, Revogação 2FA/`sid`, Pin Preferences e Dev Sandbox Opt-in | `completed` | 1 | `6337b54` | `2026-12-25T05:49:10Z` |
| `SEC-03` | Isolamento Audit Logs/Métricas, IDOR SSO Turbo-Static, Storage Privado, RBAC `onlyAssignedData`/Roles e Uploads | `completed` | 1 | `ec355e4` | `2026-12-25T06:15:38Z` |
| `SEC-04` | Faturas/Wallet/Contratos, Workflow Webhook Fail-Closed, SSRF Centralizado, XSS/Mass Assignment, Cripto e CSV | `completed` | 1 | `9a41456` | `2026-12-25T06:48:00Z` |
| `SEC-05` | Rate Limiters em Camadas (Auth/Public/AI+Spending/Uploads/Exports/Webhooks), Redis Store e `TRUST_PROXY` | `completed` | 1 | `a6e6d31` | `2026-12-25T07:15:50Z` |
| `SEC-06` | Persistência PostgreSQL (`S06`/`S07`, Cold Start, Erros SQL, Readiness, Shutdown Flush, Fila, Caps e TLS) | `completed` | 1 | `f822c04` | `2026-12-25T07:40:16Z` |
| `SEC-07` | Interceptor `401` em `apiFetch`, `/widget/booking/:slug`, Erros/AbortController nas Views, Iframe URL e CORS | `completed` | 1 | `1df9302` | `2026-12-25T08:13:04Z` |
| `SEC-08` | Dockerfile Non-Root sem Source Maps, Gate CI no `docker-publish.yml`, Suíte Final e Encerramento Autônomo | `completed` | 1 | `d757f40` | `2026-12-25T08:33:16Z` |

## Sub-Etapas de Auto-Cura Criadas Automaticamente (se houver falhas)

| Sub-Etapa | Etapa Pai | Motivo / Diagnóstico | Status | Commit SHA | Concluído em (UTC) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| *(nenhuma até o momento)* | — | — | — | — | — |

---

## Checklist Detalhado por Etapa

### `SEC-01` — Guarda de Integridade do Monorepo & Estabilidade Express 4
- [x] Garantir `package.json` raiz íntegro (`kore-base`, `workspaces`, `build:admin/api/web`) e zero arquivos duplicados soltos na raiz
- [x] Criar `asyncHandler` e envolver todos os handlers `async` em `crm-foundation.ts`, `crm-shell.ts`, `crm-onboarding.ts`, `crm-s07.ts`, `crm-s09.ts`, `crm-s10.ts` e `crm-s12.ts`
- [x] Envolver handlers SSR `async` + middleware de erro 4-args + shutdown gracioso em `apps/web/src/server.ts` e guarda `unhandledRejection` em `apps/api/src/server.ts`
- [x] Adicionar suíte `sec01-monorepo-async-safety.test.ts` e validar `npm run lint && npm test && npm run build`

### `SEC-02` — Autenticação, Impersonation, API Keys e Sessões
- [x] Blindar `POST /api/v1/auth/impersonate` e `/exit` (`requireInteractiveSession`, escopo de agência/location, bloqueio de `ADMIN`, `jti` + `ReplayGuard`, claim `act`)
- [x] Aplicar deny-by-default para `req.apiKey` fora de rotas com `requireScope` explícito + `requireInteractiveSession` em rotas sensíveis
- [x] Revogar sessões no `activateTotpMfa`/`disableTotpMfa` e emitir novo `sid` + rotação de cookies em troca de senha/2FA
- [x] Separar `pinnedLocationIds`/`defaultLocationId` em preferências de usuário (sem auto-criar `ACCOUNT_ADMIN`) e definir `OAUTH_DEV_SANDBOX`/`AUTH_DEV_TOKEN_PREVIEW` como `false` por padrão
- [x] Adicionar suíte `sec02-auth-impersonation-apikeys.test.ts` e validar `npm run lint && npm test && npm run build`

### `SEC-03` — Isolamento Multi-Tenant, Audit Logs, RBAC e Storage
- [x] Persistir e filtrar `audit_logs` por `locationId`/`agencyId` e escopar `/api/dashboard/metrics` para não-`ADMIN`
- [x] Validar pertencimento de `siteId` à `locationId` e `parentOrigin` em `ALLOWED_ORIGINS` nos endpoints SSO do Turbo-Static
- [x] Restringir `/api/public/uploads/:key` a `avatar`, servir `attachment` via download autenticado com `canAccessResource` e elevar entropia de chave para 128 bits
- [x] Aplicar `onlyAssignedData` em S04/S05/S06, exigir escrita em onboarding, bloquear escalada de papéis em members/locations/orgs, validar WebP bytes 8–11, path traversal e unificar `/agencies/:agencyId/snapshots`
- [x] Adicionar suíte `sec03-isolation-rbac-storage.test.ts` e validar `npm run lint && npm test && npm run build`

### `SEC-04` — Pagamentos, Webhooks, SSRF, XSS e Criptografia
- [x] Impedir baixa direta não autenticada em `/api/public/pay/invoice/:token/pay` e restringir créditos manuais na wallet a `ADMIN`/webhooks assinados
- [x] Tornar `triggerByInboundWebhook` fail-closed, exigir `status === 'published'` e adicionar `ReplayGuard`
- [x] Proteger `/api/public/pay/document/:token/sign` contra re-assinatura e fallback para `signers[0]`
- [x] Implementar guarda SSRF centralizado (IPv6 com colchetes, IPv4-mapped, faixas privadas/CGNAT, DNS lookup, `redirect: 'error'`) em LLM Gateway, S08, S09 e S06
- [x] Corrigir XSS/mass assignment em `updateChatWidget`, `updateAgencySettings`, templates de e-mail, `logoUrl` e `planTier`
- [x] Suportar `ENCRYPTION_MASTER_KEY`, elevar entropia de tokens públicos (>=128 bits), remover PII de DTOs públicos, unificar `sanitizeCsvCell` e usar `timingSafeEqual` em digests SHA-256
- [x] Adicionar suíte `sec04-payments-ssrf-xss-crypto.test.ts` e validar `npm run lint && npm test && npm run build`

### `SEC-05` — Rate Limiting em Camadas, Redis e Anti-Abuso
- [x] Aplicar limiters dedicados em auth/impersonate/profile, rotas `/api/public/*` (com validação de slots/horários em booking), 6 endpoints AI/LLM (+ `aiSpendingLimitCents`), uploads, exports CSV e webhooks
- [x] Integrar Redis em `RateLimiter` e `ReplayGuard` quando `REDIS_ENABLED=true`, bloquear `TRUST_PROXY=true` em produção, mitigar eviction FIFO e lockout DoS por email, e limitar mapas em memória
- [x] Adicionar suíte `sec05-rate-limiting-abuse.test.ts` e validar `npm run lint && npm test && npm run build`

### `SEC-06` — Persistência PostgreSQL, Confiabilidade e Memória
- [x] Corrigir perda de dados local em `crmS06Store` e `crmS07Store` e adiar seed local no `PostgresRepository` até após hidratação PG
- [x] Propagar erros SQL em `loadSnapshot`/`loadModuleState` (sem sobrescrever dados com seed), adicionar retry/fail-fast de PG e ping real em `/healthz`/`/readyz`
- [x] Aguardar `flushToPostgres()` de `dbRepo` e `crmStore` no `shutdown()`, corrigir perda/concorrência de fila em `PgModulePersistenceCoordinator`, evitar I/O síncrono redundante e proteger `crmS11Store.flushSync`
- [x] Adicionar controle de versão/conflito otimista, ring-buffer caps em S04/S08/S09/S10/S11 e `rejectUnauthorized: true` por padrão no TLS do PostgreSQL
- [x] Adicionar suíte `sec06-persistence-reliability.test.ts` e validar `npm run lint && npm test && npm run build`

### `SEC-07` — Frontend SPA Admin, Booking Embed e CORS
- [x] Implementar interceptor `401` single-flight com refresh de token em `apps/admin/src/api.ts`
- [x] Implementar rota pública funcional `/widget/booking/:slug` (com i18n `pt-BR`, `es`, `en`)
- [x] Substituir erros silenciados e adicionar `AbortController` + estados de erro/retry nas views do admin
- [x] Validar `ssoModal.redirectUrl` no iframe Turbo-Static e ajustar CORS (`PUT` permitido, remover fallback por `Host`)
- [x] Validar `npm run lint && npm test && npm run build`

### `SEC-08` — Docker Non-Root, Gate de CI e Verificação Final
- [x] Rodar `Dockerfile` como `USER node`, remover `*.map` da imagem de produção e alinhar `API_PORT`/`PORT` no `HEALTHCHECK`
- [x] Adicionar job gate `verify` (`lint` + `test` + `build`) antes do publish GHCR/Railway em `.github/workflows/docker-publish.yml`
- [x] Criar suíte `sec08-final-hardening-verification.test.ts`, validar `npm run lint && npm test && npm run build`, fazer push em `origin/main` e pausar a rotina Cowork `[Ordem 04]`
