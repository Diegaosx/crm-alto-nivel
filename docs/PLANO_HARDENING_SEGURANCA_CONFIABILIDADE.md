# Plano Mestre de Hardening — Segurança, Isolamento Multi-Tenant, Rate Limit, Persistência e Confiabilidade (`SEC-01` a `SEC-08`)

> **Repositório:** `Diegaosx/crm-alto-nivel` (branch `main`)
> **Origem:** Auditoria completa executada com Gemini Neon (High) em 2026-12-25 cobrindo Segurança/Isolamento/Rate Limit (`apps/api`) e Persistência/Confiabilidade/Frontend/Deploy (`apps/api`, `apps/admin`, `apps/web`, `Dockerfile`, `.github/workflows`).
> **Execução Autônoma:** Rotina Cowork 24/7 `[Ordem 04]` (`*/30 * * * *`) com protocolo de **Auto-Cura e Persistência de Etapas** (sem intervenção manual, modo offline).
> **Arquivos de Controle:**
> - Roadmap JSON (fonte da verdade de estado): `docs/ghl-security-hardening-roadmap.json`
> - Checklist Operacional: `docs/CHECKLIST-HARDENING-SEGURANCA.md`

---

## 1. Protocolo de Auto-Cura e Persistência Autônoma (Self-Healing State Machine)

Este plano foi projetado para rodar 100% autônomo enquanto o usuário está offline, garantindo que **nenhuma etapa com falha seja pulada ou deixada quebrada**.

### 1.1 Estados Permitidos por Etapa (`docs/ghl-security-hardening-roadmap.json`)
- `pending`: etapa aguardando execução.
- `in_progress`: etapa em execução no ciclo atual.
- `needs_fix`: etapa tentada, porém falhou em `lint`, `test`, `build` ou critério de aceitação; **bloqueia totalmente a progressão para a próxima etapa principal**.
- `completed`: etapa 100% implementada, testada (`npm run lint && npm test && npm run build` com exit code `0`), commitada e enviada para `origin/main`.

### 1.2 Regra de Bloqueio e Criação Automática de Sub-Etapas de Correção (`SEC-0X.1`, `SEC-0X.2`, ...)
1. **Seleção Determinística:** Em cada ciclo (a cada 30 minutos), o agente lê `docs/ghl-security-hardening-roadmap.json` e escolhe a **PRIMEIRA** etapa da lista `stages` cujo `status` seja diferente de `"completed"` (`pending`, `in_progress` ou `needs_fix`).
2. **Se a etapa `SEC-0X` falhar em qualquer validação ou não puder ser concluída integralmente no ciclo:**
   - **PROIBIDO avançar para `SEC-0(X+1)`.**
   - O agente deve reverter apenas alterações quebradas (ou isolar o problema sem quebrar `main`), registrar o diagnóstico exato em `lastError`, incrementar `attempts` e marcar `SEC-0X` com `status: "needs_fix"`.
   - O agente cria imediatamente uma sub-etapa de recuperação **`SEC-0X.1`** (ou `SEC-0X.2`, `SEC-0X.3`... até o limite de segurança `maxSubStagesPerParent: 5`) inserida **imediatamente após `SEC-0X`** (e **antes** de `SEC-0(X+1)`), com:
     - `parentId: "SEC-0X"`
     - `status: "pending"`
     - `title`: descrição objetiva da causa raiz e correção necessária
     - `errorContext`: comando que falhou, arquivo/linha e mensagem exata.
   - Se a etapa `SEC-0X` atingir `maxSubStagesPerParent` sem resolução imediata por depender de uma etapa posterior, o agente registra uma etapa de fechamento no final da fila (`SEC-09+`, `status: "pending"`) antes do encerramento automático, garantindo que o Cowork nunca pause com pendências abertas.
3. **Resolução da Sub-Etapa (`SEC-0X.1`):**
   - No ciclo seguinte, a fila seleciona `SEC-0X.1` (ou a etapa `needs_fix` pendente) antes de qualquer etapa posterior.
   - Assim que a correção passa 100% em `npm run lint && npm test && npm run build` (exit code `0`), o agente marca **`SEC-0X.1` como `completed`** e, validados todos os itens do pai, marca **`SEC-0X` como `completed`**, commita, faz `git push origin main` e libera o ciclo seguinte para `SEC-0(X+1)`.
4. **Guarda Anti-Corrupção do Monorepo (Pré e Pós-Ciclo):**
   - Antes de editar e antes de commitar, verificar que `package.json` na raiz possui `"name": "kore-base"` e `"workspaces": ["packages/*", "apps/*"]`. Caso algum auto-sync externo tenha sobrescrito `package.json` ou criado arquivos duplicados na raiz (`404.html`, `index.html`, `web-server.js`, `postgres-schema.sql`, `crm-*.ts`, `crm_multi_tenant_store.json`, `CHECKLIST-*.md`, `*-roadmap.json`), restaurar/limpar imediatamente antes de rodar `lint/test/build`.
5. **Auto-Pause Exclusivo no 100% Verde:**
   - A rotina Cowork `[Ordem 04]` só pode se autopausar quando **TODAS** as etapas em `stages` (incluindo quaisquer sub-etapas `.1`/`.2` ou etapas finais `SEC-09+`) estiverem `status: "completed"`, `npm run lint && npm test && npm run build` retornarem `0`, `git status` estiver limpo e o push em `origin/main` tiver sido concluído.

---

## 2. Blindagem Contra Regressão (Obrigatória em Todas as Etapas)

Preservar integralmente tudo que foi validado nas entregas `QA-01` a `QA-08`:
- Suíte existente de 70+ testes (`src/security/crypto-shield.test.ts`, `ai-engine.test.ts`, `s01`..`s12`, `qa02-i18n-regression.test.ts`, `qa08-postgres-security-e2e.test.ts`).
- Motor de IA (`/settings/ai-engine`, HubAgy OpenAI-compatible + busca live de modelos + fallback OpenRouter + AES-256-GCM).
- Shell global GHL v2, i18n 100% (`pt-BR` com acentuação nativa, `es`, `en`), CRUD completo em todos os módulos S01–S12, ponte Turbo-Static HMAC/SSO e persistência unificada PostgreSQL `crm_module_state`.
- Escopo exclusivo em `/opt/agy-workspaces/Diegaosx/crm-alto-nivel` (`main`). Nunca modificar `Kore-Base`, `Turbo-Static` ou `painel-agy`.

---

## 3. Detalhamento das 8 Etapas (`SEC-01` a `SEC-08`)

### `SEC-01-MONOREPO-RECOVERY-ASYNC-SAFETY` (CRÍTICO — Integridade do Monorepo & Estabilidade Express 4)
- Garantir integridade do `package.json` raiz (`kore-base`, `workspaces`, `build:admin/api/web`, `audit:prod`) e ausência de arquivos duplicados soltos na raiz.
- Criar helper compartilhado `asyncHandler` (`apps/api/src/utils/async-handler.ts` ou similar) e envolver todos os 8 handlers `async` sem guarda em Express 4:
  - `apps/api/src/routes/crm-onboarding.ts` (linhas ~272, ~637)
  - `apps/api/src/routes/crm-s09.ts` (linhas ~621, ~744)
  - `apps/api/src/routes/crm-s10.ts` (linhas ~667, ~976, ~1030)
  - `apps/api/src/routes/crm-s12.ts` (linha ~1222)
- Envolver os 2 handlers `async` SSR em `apps/web/src/server.ts` (~261, ~278), adicionar middleware de erro de 4 argumentos no Express do `apps/web`, adicionar shutdown gracioso (`SIGINT`/`SIGTERM`) no `apps/web` e guarda de `unhandledRejection` com log estruturado em `apps/api/src/server.ts`.
- Criar suíte `apps/api/src/crm/sec01-monorepo-async-safety.test.ts` validando integridade do monorepo e tratamento limpo de rejeições assíncronas (retornando JSON `500` sem derrubar o processo).

### `SEC-02-AUTH-IMPERSONATION-APIKEY-SESSIONS` (CRÍTICO + ALTO — Autenticação, Impersonation, API Keys e Sessões)
- **C-01 (Impersonation Escalation):**
  - Exigir `requireInteractiveSession` em `POST /api/v1/auth/impersonate` e `POST /api/v1/auth/impersonate/exit`.
  - Para não-system-admins: exigir `locationId` explícito validado via `requireLocationAccess`, validar que o ator é `agency_owner`/`agency_admin` da agência dessa location, validar que `targetUserId` pertence à mesma agência/location e **proibir terminantemente** impersonation de `UserRole.ADMIN` ou de papel superior ao do ator.
  - Adicionar claim `jti` + `ReplayGuard` no `restoreToken`, validar `req.auth.sub === verified.targetUserId` no `/exit`, e incluir claim `act` no JWT de impersonation bloqueando mutações sensíveis de credencial/2FA enquanto impersonado.
- **C-02 (API Key Scope Bypass):**
  - Implementar modelo *deny-by-default* para `req.apiKey` em `apps/api/src/server.ts`: bloquear chaves de API em `/api/v1/*`, `/api/profile/*`, `/api/users/*`, `/api/settings`, `/api/admin/*` e `/api/logs` a menos que a rota declare explicitamente `requireScope(...)`.
  - Exigir `requireInteractiveSession` em todas as rotas de credenciais/segurança/admin (`/api/profile/password`, `/api/profile/2fa/*`, `/api/users` mutações, `/api/settings`, `/api/admin/*`).
- **H-05 (Revogação de Sessão 2FA e `sid` em JWT Rotacionado):**
  - Chamar `this.bumpTokenVersion(target)` em `activateTotpMfa` e `disableTotpMfa` (`repository.ts`) para revogar todas as `userSessions` e refresh tokens existentes.
  - Em `POST /api/profile/password`, `/api/profile/2fa/enable` e `/api/profile/2fa/disable`, criar nova sessão de dispositivo (`createDeviceSession`), incluir `sid` no novo JWT e rotacionar cookies `kore_session`/`kore_refresh`.
- **M-05 (Pin/Default Privilege Retention):**
  - Desacoplar `pinnedLocationIds` e `defaultLocationId` em mapa/estrutura de preferências do usuário em `crm-store.ts`, sem auto-criar registros permanentes de `ACCOUNT_ADMIN` em `locationMembers`.
- **M-07 (Dev Sandbox Footgun):**
  - Alterar `OAUTH_DEV_SANDBOX` e `AUTH_DEV_TOKEN_PREVIEW` em `apps/api/src/config/env.ts` para `false` por padrão (opt-in explícito apenas via variável de ambiente em desenvolvimento local).
- Criar suíte `apps/api/src/crm/sec02-auth-impersonation-apikeys.test.ts` (registrando no `apps/api/package.json`).

### `SEC-03-TENANT-ISOLATION-AUDIT-RBAC-STORAGE` (CRÍTICO + ALTO — Isolamento Multi-Tenant, Audit Logs, RBAC e Storage)
- **C-03 (Vazamento Global de Audit Logs e Métricas):**
  - Persistir `agencyId` e `locationId` em todas as entradas de `audit_logs` e filtrar estritamente `GET /api/v1/locations/:locationId/settings-v2/audit-logs` por `locationId` e `GET /api/v1/agencies/:agencyId/settings/audit-logs/export.csv` por `agencyId` (+ locations da agência).
  - Escopar `GET /api/dashboard/metrics` para métricas do próprio usuário/tenant quando `role !== ADMIN` (ou exigir `requireAdmin` para contagens globais da plataforma).
- **H-01 (IDOR Cross-Tenant no SSO Turbo-Static):**
  - Validar em `crm-foundation.ts` (`POST /locations/:locationId/turbo-static/sso`) e `crm-s10.ts` (`POST /locations/:locationId/sites/sso`) que `siteId` pertence à `req.crmLocation.id` (`turboStaticSiteId` ou registro em `crmS10Store.listSites(locationId)`).
  - Validar `parentOrigin` contra `env.ALLOWED_ORIGINS` (ou derivar exclusivamente de `env.ADMIN_URL`).
- **H-06 (Exposição Pública de Anexos Privados):**
  - Restringir `GET /api/public/uploads/:key` exclusivamente a arquivos com `scope === 'avatar'`.
  - Servir arquivos `attachment` apenas via endpoint autenticado `GET /api/storage/files/:id/download` com `requireAuth` + `canAccessResource` (ou URL pré-assinada curta de 60s no S3/R2).
  - Aumentar a entropia das chaves de storage para >= 128 bits (`crypto.randomBytes(16)`).
- **H-07 (RBAC Granular & Escalada de Papéis):**
  - Aplicar `req.crmLocationMember?.onlyAssignedData` nas leituras, exports, detalhes, updates, deletes e bulk actions de `crm-s04`, `crm-s05` e `crm-s06` quando o ator for `ACCOUNT_USER`.
  - Exigir permissão de escrita (`settings`/`launchpad`, `'write'`) nas rotas mutáveis de `crm-onboarding.ts` e `PATCH /onboarding`.
  - Impedir `agency_admin` de atribuir `agency_owner`, impedir auto-escalada de papel em `/agencies/:agencyId/members` e `/locations/:locationId/members`, validar existência de `userId`, restringir `DELETE /locations/:locationId` a agency admins/system admins, e impedir org `admin` de remover org `owner` (`server.ts`).
- **M-06 & M-07 (Upload Hardening & Route Shadowing):**
  - Validar bytes 8–11 (`57454250` = `WEBP`) para `image/webp` em `crypto-shield.ts`.
  - Rejeitar explicitamente `.` e `..` em `storage-service.ts` e validar `candidate.startsWith(resolvedDir + path.sep)`.
  - Alinhar limite de payload para `/api/v1/locations/:locationId/media-storage/upload` e eliminar route shadowing em `/api/v1/agencies/:agencyId/snapshots` (unificando com verificação SHA-256).
- Criar suíte `apps/api/src/crm/sec03-isolation-rbac-storage.test.ts`.

### `SEC-04-PAYMENTS-WEBHOOKS-SSRF-XSS-CRYPTO` (CRÍTICO + ALTO + MÉDIO — Integridade Financeira, Webhooks, SSRF, XSS e Criptografia)
- **C-04 (Fatura Pública e Auto-Crédito na Wallet):**
  - Em `POST /api/public/pay/invoice/:token/pay`, não marcar fatura como `paid` diretamente sem liquidação; exigir sessão/intenção de checkout ou confirmação via webhook assinado do gateway (mantendo ação administrativa autenticada para baixa manual de fatura).
  - Em `POST /api/v1/locations/:locationId/wallet/transactions`, restringir lançamentos de crédito (`topup`, `welcome_credit`, `refund`) a `UserRole.ADMIN` ou callbacks assinados de pagamento.
- **H-02 (Workflow Webhook Fail-Open, Replay e Rascunho):**
  - Em `crm-s08-store.ts` (`triggerByInboundWebhook`), falhar fechado (HTTP `500`/`401`) se `encryptedInboundHmacSecret` não puder ser descriptografado; exigir `wf.status === 'published'`; aplicar `ReplayGuard(300_000)` por `${wf.id}:${timestamp}:${signature}`.
- **H-03 (Re-assinatura Pública de Contratos):**
  - Em `crm-s07-store.ts` (`signDocument`), rejeitar assinatura se `doc.status` não for assinável (`waiting_for_others`/`sent`), exigir correspondência exata com signatário ainda não assinado (remover fallback `|| doc.signers[0]`) e congelar `sha256Hash`/`certificateIssuedAt` após `completed`.
- **H-04 (SSRF Centralizado):**
  - Criar helper centralizado `assertSafeOutboundUrl` (ex: `apps/api/src/security/ssrf-guard.ts`) que remove colchetes IPv6, bloqueia `0.0.0.0/8`, `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `100.64.0.0/10`, `::`, `::1`, `fc00::/7`, `fe80::/10` e IPv4-mapped IPv6 (`::ffff:*`), valida resolução DNS (`dns.lookup(..., { all: true })` quando aplicável) e usa `redirect: 'error'` nos `fetch()` do `llm-gateway.ts`. Aplicar também em `crm-s08-store.ts`, `crm-s09-store.ts` e trigger links `crm-s06.ts` (substituindo regex por `new URL()`).
- **H-08 (XSS Armazenado e Mass Assignment):**
  - Validar estritamente campos de `updateChatWidget` (`brandColor` hex `/^#[0-9a-fA-F]{3,6}$/`, `position` enum `'left' | 'right'`, escape HTML em atributos do snippet).
  - Substituir spread direto em `updateAgencySettings` por allowlist explícita (bloqueando sobrescrita direta de `stripeConnected`, `customMenuLinks`, `announcements`).
  - Sanitizar `bodyHtml` de templates de e-mail, validar `logoUrl` contra `javascript:`/`data:`, e restringir alteração de `planTier` a `UserRole.ADMIN`.
- **M-03, M-04, L-01, L-02 (Cripto, Entropia, PII e CSV):**
  - Adicionar suporte a `ENCRYPTION_MASTER_KEY` separado de `JWT_SECRET` (com fallback seguro e compatível para segredos já cifrados + derivação por domínio).
  - Elevar entropia de novos tokens/códigos públicos (invoices, documents, webhooks, certificates, audits) para >= 128 bits e retornar DTO público mínimo sem `locationId`, `recipientEmail` ou IPs de signatários.
  - Unificar `sanitizeCsvCell` em `crypto-shield.ts` removendo `\r\n` e neutralizando `/^\s*[=+\-@|\t\r]/` em todos os 6 stores.
  - Substituir comparações `===`/`.indexOf()` de digests SHA-256 em `repository.ts` por `crypto.timingSafeEqual`.
- Criar suíte `apps/api/src/crm/sec04-payments-ssrf-xss-crypto.test.ts`.

### `SEC-05-RATE-LIMITING-REDIS-ANTIBRUTEFORCE` (ALTO + MÉDIO — Rate Limiting em Camadas, Redis e Anti-Abuso)
- **H-09 (Rate Limiters Dedicados por Camada):**
  - Limiter estrito de autenticação/credenciais (IP + usuário) em `/api/v1/auth/impersonate*`, `/api/profile/password`, `/api/profile/2fa/*`, `/api/profile/send-verification`, `/api/auth/verify-email`, `/api/auth/reset-password`, `/api/auth/magic-link/verify`.
  - Limiter estrito de rotas públicas em `/api/public/booking/*` (validando também disponibilidade contra `getAvailableSlots()` e protegendo contra `HH:mm` inválido / `Number.isNaN(startMs)`), `/api/public/pay/*`, `/api/public/verify/*`, `/api/public/wf/*`, `/api/public/t/*`, `/api/public/q/*`, `/api/public/audit/*`, `/api/public/video-testimonial/*`.
  - Limiter dedicado de IA/LLM por usuário e location + enforcement de `aiSpendingLimitCents` nos 6 endpoints de IA (`/api/v1/ask-ai/chat`, `/onboarding/chat`, `/ai-agents/content/generate`, `/ai-studio/projects/generate`, `/agencies/:agencyId/ask-ai/...`, `/api/infra/llm/execute`).
  - Limiters dedicados para uploads, exports CSV e buckets separados para webhooks.
- **M-01 (Arquitetura RateLimiter / ReplayGuard / Proxy / Memória):**
  - Adicionar suporte opcional a Redis em `RateLimiter` e `ReplayGuard` quando `REDIS_ENABLED=true` (com fallback transparente em memória quando desativado).
  - Rejeitar `TRUST_PROXY=true` em produção (`parseTrustProxy`), exigindo número de hops ou CIDR confiável.
  - Proteger `RateLimiter` contra eviction FIFO por flood e combinar `(ip + email)` em `authIdentityLimiter` para evitar DoS de bloqueio direcionado de contas.
  - Limitar tamanho máximo dos mapas `readNotificationIdsByUser` (`crm-shell.ts`) e `seenRevalidationSignatures` (`apps/web/src/server.ts`).
- Criar suíte `apps/api/src/crm/sec05-rate-limiting-abuse.test.ts`.

### `SEC-06-PERSISTENCE-POSTGRES-RELIABILITY` (CRÍTICO + ALTO + MÉDIO — Persistência PostgreSQL, Shutdown, TLS e Limites de Memória)
- **Crit-2 (`crmS06Store` e `crmS07Store`):** Executar `this.ensureLoaded()` antes de `pgModulePersistence.initializeStore()` e só definir `this.loaded = true` após carregar os dados reais (PG ou disco).
- **Crit-3 (`PostgresRepository` Cold Start):** Adiar bootstrap local até `initializeExternalDrivers()` tentar conexão e hidratação via PostgreSQL.
- **Crit-4 (Erros Transitórios de PG):** Fazer `pgDriver.loadSnapshot()` e `pgDriver.loadModuleState()` lançarem exceção em erros SQL/rede (retornar `null` apenas quando `res.rows.length === 0`); em produção, abortar boot se a hidratação falhar em vez de sobrescrever com estado vazio/seed.
- **High-7 (Boot Fail-Fast + `/healthz` / `/readyz` Reais):** Retry com backoff exponencial ao conectar no PG quando `IS_PRODUCTION && POSTGRES_ENABLED`, falhando o boot se esgotado; validar `await pgDriver.ping()` em `/readyz` (e retornar `503` em `/healthz` se PG estiver habilitado e desconectado).
- **High-8 (Shutdown e Fila de Escrita):** Adicionar `flushToPostgres(): Promise<void>` em `dbRepo` e `crmStore` e aguardar ambos em `shutdown()` antes de `pgDriver.close()`. Em `PgModulePersistenceCoordinator`, re-enfileirar payloads em caso de erro transitório com backoff limitado e impedir concorrência dupla em `drainQueue()`.
- **High-10 (I/O Síncrono & `crmS11Store`):** Pular gravação síncrona em disco quando `pgDriver.isActive()`, envolver `crmS11Store.flushSync` em `try/catch`, usar arquivo temporário único por PID/nonce, remover pretty-print (`null, 2`) e adicionar `.unref()` aos timers de `crm-s04-store.ts` e `crm-s05-store.ts`.
- **High-6, Med-13 e Med-16 (Concorrência, Caps e TLS):** Adicionar coluna/cheque otimista de `version` (ou metadado de revisão com aviso de conflito), aplicar ring-buffer caps nos arrays sem limite de `S04`, `S08`, `S09`, `S10` e `S11`, e alterar TLS do `pg-driver.ts` para `rejectUnauthorized: true` por padrão (configurável via `POSTGRES_SSL_REJECT_UNAUTHORIZED` / `POSTGRES_SSL_CA`).
- Criar suíte `apps/api/src/crm/sec06-persistence-reliability.test.ts`.

### `SEC-07-FRONTEND-AUTH-BOOKING-ERRORS` (ALTO + MÉDIO + BAIXO — Resiliência da SPA Admin, Booking Embed e CORS)
- **High-11 (Interceptor `401` Single-Flight em `apiFetch`):** Implementar renovação automática de sessão em `apps/admin/src/api.ts` usando `navigator.locks` (com fallback em memória) chamando `POST /api/auth/refresh`, repetindo a requisição original 1x com o novo token e disparando logout limpo se o refresh falhar.
- **Med-14 (Embed `/widget/booking/:slug` Funcional):** Adicionar rota pública `/widget/booking/:slug` em `isValidAdminSpaRoute` + componente público `PublicBookingWidgetView` integrado a `GET /api/public/booking/:slug` e `POST /api/public/booking/:slug/book` para que o iframe copiado em Calendários funcione sem 404 (com i18n `pt-BR`, `es`, `en`).
- **Med-15 (Fim dos Erros Silenciados e `useEffect` com `AbortController`):** Substituir `.catch(() => undefined)` / `catch {}` vazios e exibir estados explícitos de erro/retry nas views `AgencySettingsModuleView.tsx`, `GhlShellLayout.tsx`, `ConversationsModuleView.tsx`, `MediaStorageModuleView.tsx`, `MembershipsModuleView.tsx`, `WorkflowCanvasBuilder.tsx`, `AiStudioView.tsx` e `WorkspaceView.tsx`.
- **Low-17 & Low-02 (Iframe URL & CORS):** Validar esquema `https:`/`http:` e origem permitida em `ssoModal.redirectUrl` (`SitesModuleView.tsx`); adicionar `PUT` em `Access-Control-Allow-Methods` e remover fallback dinâmico por cabeçalho `Host` em `isOriginAllowed` (`apps/api/src/server.ts`).
- Garantir `npm run lint && npm test && npm run build` verdes em todos os 4 workspaces.

### `SEC-08-DOCKER-CI-HARDENING-FINAL-AUDIT` (ALTO + MÉDIO — Container Não-Root, CI Gate e Verificação Final)
- **Med-16 (Dockerfile & Build de Produção):**
  - Executar stage `runner` como `USER node` (com permissões adequadas em `/app` e `/app/.data`).
  - Desabilitar/excluir `*.map` (source maps) da imagem final de produção em `apps/api/scripts/build-server.mjs` e `Dockerfile`.
  - Alinhar `API_PORT` e `PORT` no `HEALTHCHECK` do `Dockerfile` e `env.ts`.
- **High-12 (Gate de CI no Deploy Docker):**
  - Atualizar `.github/workflows/docker-publish.yml` para incluir job pré-requisito `verify` (`npm ci`, `npm run lint`, `npm test`, `npm run build`) antes do build/push no GHCR e do webhook do Railway.
- **Verificação Consolidada Final:**
  - Criar suíte `apps/api/src/crm/sec08-final-hardening-verification.test.ts` auditando integridade do monorepo, `Dockerfile` (non-root, sem `.map`, com `postgres-schema.sql`), `docker-publish.yml` (gate `verify`), headers CORS/CSP e presença de todas as suítes `sec01`..`sec08`.
  - Executar `npm run lint && npm test && npm run build` com exit code `0`, validar que 100% das etapas (inclusive eventuais `.1`/remediações) estão `completed`, fazer commit/push em `origin/main` e pausar automaticamente a rotina Cowork `[Ordem 04]`.
