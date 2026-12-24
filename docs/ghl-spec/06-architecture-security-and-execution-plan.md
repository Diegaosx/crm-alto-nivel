# Especificacao 06 — Arquitetura Tecnica, Seguranca Kore-Base, Banco PostgreSQL, Integracao Turbo-Static e Plano de Execucao

## 1. Principios Arquiteturais sobre o `Diegaosx/Kore-Base`

O **CRM Alto Nivel** (`Diegaosx/crm-alto-nivel`) herda 100% da espinha dorsal de engenharia e seguranca do **`Diegaosx/Kore-Base`** — nunca enfraquecendo ou contornando nenhum mecanismo de protecao existente:

| Componente Herdado do `Kore-Base` | Papel Obrigatorio no `CRM Alto Nivel` |
| :--- | :--- |
| **`apps/api/src/server.ts` (Express + SPA Routing + `qrcode`)** | Servidor HTTP Express com `compression`, `rawBody` preservado para validacao HMAC, rate limiters globais/auth/identidade, `qrcode` ja instalado para QR Code de Login Mobile no Profile Menu e MFA TOTP. No Sprint 02, estender o roteamento da SPA alem de `VALID_ADMIN_SPA_PATHS` para aceitar todas as rotas `/v2/location/:locationId/*` e `/v2/agency/*` mantendo `404` estrito para rotas desconhecidas de `/api/*`. |
| **`apps/api/src/security/crypto-shield.ts`** | Hashing de senhas com `scrypt` + dummy-hash anti-enumeracao; JWT `HS256` com `tv` (token version) e `sid` (session id); tokens prefixados (`kr_`, `ev_`, `ml_`, `rt_`, `oi_`); API keys escopadas (`kb_live_*` e `kb_agency_live_*`); **`encryptSecretAtRest` / `decryptSecretAtRest` (`AES-256-GCM`)** para TODA credencial externa (Stripe, PayPal, Asaas, Mercado Pago, Twilio, SMTP/Mailgun/SES, WhatsApp, Google/Outlook/Meta OAuth, `TURBO_STATIC_CONTROL_KEY`); MFA `RFC 6238 TOTP` + backup codes; PKCE OAuth (`generatePkcePair`); assinatura/verificacao HMAC (`signWebhookPayload`, `verifyWebhookSignature`) + `ReplayGuard` para webhooks do `Turbo-Static`, gateways e automacoes; `validateFileUpload` por magic bytes; `RateLimiter`. |
| **`apps/api/src/db/postgres-schema.sql` & `pg-driver.ts`** | Banco relacional PostgreSQL com chaves estrangeiras, indices compostos por `(agency_id, location_id, ...)`, soft-delete recuperavel (`deleted_at` para `Contacts > Restore`), e `audit_logs` imutavel. |
| **`apps/api/src/infra/queue-cache.ts`** | Motor hibrido Redis (`ioredis`) + `BullMQ` (com fallback automatico em memoria para dev/testes) alimentando as filas assincronas: `workflow-engine`, `bulk-actions`, `omnichannel-dispatch`, `scheduled-campaigns`, `ai-agent-jobs`, `snapshot-provisioner` e `turbo-static-sync`. |
| **`apps/api/src/services/llm-gateway.ts`** | Gateway unificado de IA (`Gemini`, `OpenRouter`, `Meta Llama`) com contabilizacao exata de tokens/custos para `Ask AI`, `AI Studio`, `Managed Agents`, `Conversation AI`, `Voice AI`, `Content AI`, `Reviews AI` e `Dashboard Summary` debitando de `wallets` / `wallet_transactions` com respeito estrito ao `spending_limit` do `AI Suite`. |
| **`apps/api/src/services/storage-service.ts`** | Armazenamento Cloudflare R2 / AWS S3 SigV4 (com fallback local) servindo `Media Storage`, anexos de `Conversations`, uploads de `Courses/Communities`, `Video Testimonials`, logos de `Brand Boards` e `Agency > Media Storage Usage`. |
| **`apps/api/src/services/mail-service.ts`** | Envio de e-mails transacionais (`System Emails` White-Label), `Conversations`, `Marketing > Emails`, `Workflows > Send Email` e `Payments > Invoices/Receipts`. |
| **`packages/shared/src/i18n.ts` (`Locale = 'pt-BR' \| 'es' \| 'en'`)** | Internacionalizacao modular rigorosamente nos **3 idiomas do Kore-Base** (`pt-BR`, `es`, `en`) compartilhada entre `apps/admin`, `apps/web` e `apps/api`, sincronizada via `?locale=` com o `Turbo-Static`. |

---

## 2. Modelo de Dados PostgreSQL Multi-Tenant (`agency_id` -> `location_id`)

Todas as tabelas de negocio exigem isolamento logico obrigatorio por `agency_id` e `location_id` (validado em middleware de autorizacao a cada requisicao HTTP via header `x-location-id` ou rota `/api/v1/locations/:locationId/*`, verificando membership em `location_members` ou papel `AGENCY_OWNER / AGENCY_ADMIN` da agencia proprietaria).

### 2.1. Nucleo Multi-Tenant, Carteira, Onboarding e Snapshots (`Sprint 01 & Sprint 03`)
- `agencies`: `id`, `name`, `slug`, `owner_user_id`, `logo_url`, `white_label_domain`, `api_domain`, `custom_css`, `custom_js`, `plan_tier` (`starter_97 | unlimited_297 | saas_pro_497`), `stripe_connect_encrypted`, `reselling_config_json`, `compliance_flags_json`, `desktop_app_config_json`, `mobile_app_config_json`, `created_at`, `updated_at`.
- `locations` (Sub-Accounts): `id` (ex.: estilo 20 chars alfanumerico ou UUID), `agency_id`, `friendly_name`, `legal_name`, `email`, `phone`, `website`, `niche`, `currency`, `timezone`, `platform_locale` (`pt-BR | es | en`), `outbound_locale`, `logo_url`, `address_json`, `authorized_rep_json`, `general_flags_json` (allow duplicate contact/opportunity, merge FB, disable contact tz, hard bounce invalid, validate phone), `call_voicemail_json`, `missed_call_textback_json`, `turbo_static_site_id`, `status` (`active | paused | deleted`), `created_at`, `updated_at`.
- `location_members`: `id`, `location_id`, `user_id`, `role` (`ACCOUNT_ADMIN | ACCOUNT_USER`), `permissions_json` (toggles individuais para todos os 18 modulos + sub-acoes), `only_assigned_data` (`boolean`), `extension`, `working_hours_json`, `email_signature`, `is_default_location`, `is_pinned`.
- `wallets` & `wallet_transactions`: `id`, `agency_id`, `location_id` (nullable para carteira de agencia), `balance_cents`, `currency`, `auto_recharge_enabled`, `auto_recharge_threshold_cents`, `auto_recharge_amount_cents`, `ai_spending_limit_cents` (padrao `15000` = `$150.00`), `ai_spent_month_cents`, `ai_plan` (`pay_per_use | unlimited`); `wallet_transactions` registra `type` (`welcome_credit | quick_win_bonus | onboarding_call_bonus | trial_skip_bonus | topup | sms_usage | voice_usage | email_usage | ai_usage | workflow_pro`), `amount_cents`, `markup_cents`, `metadata_json`, `created_at`.
- `location_onboarding_states`: `location_id`, `answers_json` (4 respostas do `Ask AI` + `detected_domain`), `provisioned_assets_json` (mapa exato dos **63 ativos em 17 categorias**), `quick_wins_json` (`contact_done`, `calendar_done`, `pipeline_done`, `wallet_steps_completed`), `completed_at`.
- `snapshots` & `snapshot_deployments`: pacotes versionados contendo os 17 grupos de ativos (incluindo `turbo_static_manifest_json` para funis/sites/forms/surveys/quizzes), links de compartilhamento assinados e historico de aplicacao em sub-contas.

### 2.2. Dashboards, Contatos, Empresas, Objetos Customizados e Oportunidades (`Sprint 04 & Sprint 05`)
- `dashboards`, `dashboard_widgets`, `dashboard_sticky_notes`: suporta multiplos paineis por sub-conta, permissoes por usuario/papel, temas e catalogo completo dos 235 widgets + custom metrics.
- `companies`: `id`, `location_id`, `name`, `phone`, `email`, `website`, `address`, `state`, `city`, `postal_code`, `country`, `description`, `domain_name`, `created_by`, `created_at`, `updated_at`.
- `contacts`: `id`, `location_id`, `company_id`, `first_name`, `last_name`, `email`, `additional_emails_json`, `phone`, `additional_phones_json`, `source`, `assigned_user_id`, `followers_json`, `dnd_all`, `dnd_channels_json`, `lead_score`, `address_json`, `timezone`, `birthday`, `website`, `custom_fields_json`, `attribution_first_json`, `attribution_last_json`, `deleted_at` (suporta `Restore` por 60 dias!).
- `tags`, `contact_tags`, `smart_lists`, `contact_notes`, `tasks`, `bulk_actions`, `custom_objects`, `custom_object_records`, `custom_fields`, `custom_values`, `scoring_rules`.
- `pipelines`, `pipeline_stages` (`position`, `win_probability_pct`, `show_in_funnel`, `show_in_pie`), `opportunities` (`status`: `open | won | lost | abandoned`, `monetary_value_cents`, `source`, `assigned_user_id`, `stage_id`, `pipeline_id`, `contact_id`, `company_id`, `followers_json`).

### 2.3. Calendarios e Conversas Omnichannel (`Sprint 05 & Sprint 06`)
- `calendar_groups`, `calendars` (`kind`: `personal | round_robin | class | collective | event | service | rental`, `slug`, `availability_json`, `form_config_json`, `payment_config_json`, `notification_config_json`, `customization_json`), `calendar_connections` (tokens OAuth cifrados), `appointments` (`status`: `confirmed | showed | noshow | cancelled | invalid`, `start_at`, `end_at`, `timezone`, `meeting_url`, `contact_id`, `assigned_user_id`, `calendar_id`).
- `conversations` (`contact_id`, `assigned_user_id`, `followers_json`, `unread_count`, `starred`, `last_channel`, `last_message_at`, `sla_breached_at`, `archived`), `messages` (`direction`: `inbound | outbound | internal`, `channel`: `sms | email | whatsapp | live_chat | ig | fb | gmb | voice | review | system`, `body`, `html_body`, `subject`, `attachments_json`, `status`, `scheduled_for`, `external_id`, `recording_url`, `transcript_text`), `manual_actions`, `snippets`, `trigger_links`, `trigger_link_clicks`.

### 2.4. Pagamentos, Automacao, IA, Marketing, Memberships, Reputacao e Marketplace (`Sprint 07 a Sprint 12`)
- **Payments:** `payment_integrations` (credenciais cifradas), `products`, `product_prices`, `product_variants`, `product_collections`, `coupons`, `gift_cards`, `invoices`, `invoice_items`, `documents_contracts` (com blocos e certificado de assinatura SHA-256), `orders`, `abandoned_checkouts`, `subscriptions`, `payment_links`, `transactions`, `payment_settings`, `shipping_profiles`, `pickup_locations`.
- **Automation:** `workflow_folders`, `workflows` (`status`: `draft | published`, `nodes_json`, `edges_json`, `triggers_json`, `settings_json`), `workflow_enrollments`, `workflow_execution_logs`.
- **AI Agents & AI Studio:** `ai_agents` (`kind`: `managed | voice | conversation`), `knowledge_bases`, `kb_sources`, `kb_chunks`, `kb_gaps`, `ai_agent_logs`, `content_ai_generations`, `ai_studio_sessions`.
- **Marketing:** `social_accounts`, `social_posts`, `email_campaigns`, `email_templates`, `countdown_timers`, `affiliate_campaigns`, `affiliates`, `affiliate_commissions`, `brand_boards`, `ad_accounts`, `prospecting_reports`.
- **Memberships, Reputation, Reporting & Marketplace:** `courses`, `course_modules`, `course_lessons`, `course_offers`, `course_enrollments`, `communities`, `community_posts`, `certificates_credentials`, `review_requests`, `reviews`, `video_testimonials`, `review_widgets`, `custom_reports`, `marketplace_apps`, `installed_apps`, `private_integrations`, `feature_labs`, `custom_menu_links`, `agency_announcements`.

---

## 3. Servico Ponte `Turbo-Static` (`apps/api/src/services/turbo-static-bridge.ts`)

Todo acesso do `crm-alto-nivel` ao microservico `Diegaosx/Turbo-Static` passa por um unico cliente tipado, resiliente e auditado:

- **Variaveis de Ambiente (`.env`):**
  - `TURBO_STATIC_BASE_URL` (ex.: `https://turbo-static.interno` ou URL configurada)
  - `TURBO_STATIC_CONTROL_KEY` (cifrada em repouso ou injetada via secret manager)
  - `TURBO_STATIC_WEBHOOK_SECRET` (chave compartilhada para `verifyWebhookSignature` + `ReplayGuard`)
- **Metodos Principais de `turbo-static-bridge.ts`:**
  - `healthCheck()` -> `GET /api/control/health`
  - `provisionOnboardingSites(locationId, industry, brandData)` -> `POST /api/control/onboarding/provision-sites`
  - `listTemplates(filters)` / `createTemplate(payload)` / `cloneTemplateToLocation(templateId, locationId)` -> `/api/control/templates/*`
  - `listFunnels(locationId)` / `createFunnel(...)` / `listSites(locationId, kind)` -> `/api/control/locations/:locationId/*`
  - `createEmbedSsoSession(siteId, { locationId, userId, role, locale, view, entityId })` -> `POST /api/control/sites/:siteId/sso`
  - `syncBrandBoard(locationId, brandBoard)` -> `POST /api/control/locations/:locationId/brand-board`
  - `syncCustomValues(locationId, customValues)` -> `POST /api/control/locations/:locationId/custom-values`
  - `syncCommerceCatalog(locationId, products, coupons, shipping)` -> `POST /api/control/locations/:locationId/catalog-sync`
  - `exportLocationSnapshot(locationId)` / `importLocationSnapshot(locationId, manifest)` -> `/api/control/locations/:locationId/snapshot-*`
- **Webhook Receptor (`POST /api/v1/webhooks/turbo-static`):**
  - Valida obrigatoriamente `X-Turbo-Signature` (`HMAC-SHA256`) + `X-Turbo-Timestamp` + `ReplayGuard` (janela de 5 minutos, idempotencia por `X-Turbo-Event-Id`).
  - Traduz automaticamente cada evento do `Turbo-Static` em acoes nativas do CRM:
    - `form.submitted` / `survey.submitted` / `quiz.submitted` -> Upsert `Contact` + `Custom Fields` + `Activity` + dispara `Workflow` (`Form/Survey/Quiz Submitted`).
    - `chat.thread_message` -> Upsert `Contact` + `Conversation` + `Message (live_chat)` + aciona `Conversation AI` se ativo.
    - `checkout.step1_captured` -> Registra `abandoned_checkouts` + agenda job de 15 min na fila `BullMQ` para disparar `Abandoned Checkout` caso o pedido nao seja pago.
    - `checkout.order_requested` -> Cria `Order` + sessao de pagamento no gateway ativo de `Payments`.
    - `page.analytics_event` / `qr.scanned` -> Persiste em `Reporting` (`Attribution` + `Sites Analytics`) e dispara trigger correspondente.

---

## 4. Estrategia de Testes, Validacao e Governanca das 12 Sprints

Para cada Sprint (`S01` a `S12`) no repositorio `Diegaosx/crm-alto-nivel`:
1. **Validacao Obrigatoria antes de Commit:**
   - `npm run lint` / `tsc --noEmit` com **zero erros** em todos os workspaces (`@kore-base/shared`, `@kore-base/api`, `@kore-base/admin`, `@kore-base/web`).
   - `npm test` com testes unitarios e de integracao cobrindo isolamento multi-tenant (`location_id`), seguranca `crypto-shield.ts` e regras de negocio do sprint.
   - `npm run build` concluido com sucesso nos 4 pacotes do monorepo.
2. **Paridade i18n Estrita (`pt-BR`, `es`, `en`):**
   - Nenhuma string visivel hardcoded sem chave correspondente nos 3 dicionarios (`pt-BR`, `es`, `en`).
3. **Atualizacao de Progresso & Fila Limpa:**
   - Ao finalizar cada Sprint, atualizar `docs/CHECKLIST-EXECUCAO.md` e `docs/ghl-clone-roadmap.json` com `status: "completed"`, `commit` e `completedAt`, fazendo `git add -A && git commit && git push origin main`.
   - Ao concluir o Sprint 12 (`S12-SETTINGS-AGENCY-VIEW`), auto-pausar a rotina do Cowork 24/7 (`is_active: false`) e publicar o relatorio final de entrega.
