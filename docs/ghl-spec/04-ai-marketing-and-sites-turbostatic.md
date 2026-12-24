# Especificacao 04 — AI Studio (Beta), AI Agents (8 Abas), Marketing (9 Abas) e Sites (13 Abas via Microservico Turbo-Static)

Este documento detalha os quatro modulos de crescimento, inteligencia artificial, marketing e construcao de ativos digitais auditados ao vivo na conta de referencia GoHighLevel v2 (`diAa14bSgnmqrh5gxEml`).

**Decisao Arquitetural Central:** Todo o modulo **`Sites`** (Funnels, Websites, Stores, Webinars, Analytics, Blogs, Forms, Surveys, Quizzes, Chat Widget, QR Codes, URL Redirects) e a **`Template Library`** operam sobre o nosso microservico dedicado **`Diegaosx/Turbo-Static`** via Control Plane (`X-Control-Key`), Single Sign-On embarcado (`?embed=crm&hide_chrome=1`) e Webhooks Bidirecionais assinados com `HMAC-SHA256` (`crypto-shield.ts`), eliminando duplicacao de codigo e garantindo paginas estaticas ultra-rapidas.

---

## 1. Modulo `AI Studio` [Beta] (`/v2/location/:locationId/vibe`)

- **Identidade Auditada:** Item na sidebar com badge amarelo `Beta` levando a tela **`let's vibe`**.
- **Experiencia Funcional:**
  - Workspace generativo conversacional prompt-to-asset conectado ao `llm-gateway.ts` do Kore-Base e ao `siteClonerService` / `staticBuilderService` do **`Turbo-Static`**.
  - O usuario descreve seu negocio, oferta ou automacao em linguagem natural (em `pt-BR`, `es` ou `en`) e o **AI Studio** gera lado a lado:
    1. **Funnel / Website completo** (compilado e salvo imediatamente como projeto real no **`Turbo-Static`** via `POST /api/control/sites` + blocos visuais editaveis, com preview desktop/tablet/mobile instantaneo).
    2. **Workflow / Email Campaign / Form** (gerado em JSON estruturado e salvo diretamente no banco do `crm-alto-nivel`).
  - Historico de iteracoes conversacionais (editar secao, trocar paleta, alterar headline, publicar com 1 clique) e contabilizacao de uso no `AI Usage` / `Wallet Credits`.

---

## 2. Modulo `AI Agents` (`/v2/location/:locationId/ai-agents/*`)

### 2.1. Barra Horizontal de Sub-Navegacao (`Top Sub-Nav` — 8 Abas Exatas Auditadas)
1. `Managed Agents` (`/ai-agents/agent-studio`)
2. `Voice AI` (`/ai-agents/voice-ai`)
3. `Conversation AI` (`/ai-agents/conversation-ai`)
4. `Knowledge Base` (`/ai-agents/knowledge-base`)
5. `Agent Templates` (`/ai-agents/agent-templates`)
6. `Content AI` (`/ai-agents/content-ai`)
7. `Agent Logs` (`/ai-agents/agent-logs`)
8. `AI Usage` (`/ai-agents/ai-usage`)

### 2.2. Especificacao Detalhada das 8 Abas

#### Aba 1: `Managed Agents` (`/ai-agents/agent-studio`)
- **Cabecalho Auditado:** `Agents — Build and manage AI agents for your business` + botoes `New Folder`, `Import from` e **`Create Managed Agent`**.
- **Construtor Livre (`Build your own agent`):** Nome, objetivo/instrucao de sistema, selecao de modelo (`llm-gateway.ts`), vinculacao de `Knowledge Bases`, ferramentas autorizadas do CRM (`Read/Update Contacts`, `Book Calendar`, `Move Opportunity`, `Send Email/SMS/WhatsApp`, `Trigger Workflow`, `Query Analytics`), gatilhos (agendado por cron, evento do CRM ou sob demanda) e nivel de autonomia (`Auto-execute` vs `Ask before changes`).
- **Galeria `Start from a use case` (9 Casos de Uso Auditados):**
  1. `Social Media Posting`
  2. `Lead Research & Scoring`
  3. `Review Request`
  4. `New Deal Brief`
  5. `Email Campaign`
  6. `Weekly Creative Studio`
  7. `Prospect Finder`
  8. `Competitor Watch`
  9. `Marketing Performance Report`

#### Aba 2: `Voice AI` (`/ai-agents/voice-ai`)
- Criacao e gestao de agentes telefonicos de voz (Inbound e Outbound):
  - **Configuracao:** Nome do agente, empresa, voz/idioma (`pt-BR`, `es`, `en`), velocidade/tom, mensagem inicial de saudacao (`Initial Message`), prompt de personalidade/objetivo (`Basic` vs `Advanced Mode`), vinculacao a `Knowledge Base`.
  - **Acoes Telefonicas (`Agent Goals / Actions`):** `Call Transfer` (transferir chamada ao vivo para humano/ramal), `Trigger Workflow`, `Send SMS` durante a ligacao, `Update Contact Field`, `Book Appointment` consultando disponibilidade em `Calendars`.
  - **Atribuicao de Numero & Teste no Navegador:** Vinculacao a um numero em `Settings > Phone System`, horario de atendimento (`Working Hours`) e botao **`Make a test call`** (*Call your agent from the browser to hear how it sounds* — WebRTC direto no navegador!).

#### Aba 3: `Conversation AI` (`/ai-agents/conversation-ai`)
- **Cabecalho e KPIs Auditados:**
  - `Conversation AI Agents — Create And Manage Multiple Agents For Your Business` + botoes `Manage Knowledge Base` e **`Create Agent`**.
  - Abas/Filtros: `Agents List`, `Inbound | Outbound`, `All Channels` (SMS, WhatsApp, Live Chat do **Turbo-Static**, Instagram DM, Facebook Messenger, Google Business Messages), `All Agents`.
  - **6 Cards de KPI:** `Total Unique Contacts`, `Total Actions Triggered`, `Total Appointment Booked`, `Time Saved`, `Total Message`, `Average Messages per Contact`.
  - Tabela inferior `Total Conversations` (`Select Contact`, `Contact Name`, `Channel Name`, `Agent Name`, `Last Message Date & Time`).
- **Modos Operacionais do Bot por Agente:** `Off`, `Suggestive` (sugere resposta no composer de `Conversations` para o humano aprovar) e `Auto-Pilot` (responde autonomamente com delay humanizado configuravel, limite maximo de mensagens, pausa automatica quando humano responde e acoes de qualificacao + agendamento em `Calendars`).

#### Aba 4: `Knowledge Base` (`/ai-agents/knowledge-base`)
- **Cabecalho Auditado:** `Knowledge base — Create and manage multiple knowledge bases for your business` + botoes `Create with AI` e **`Create knowledge base`**.
- **Barra `AI Search across your Knowledge Base`:** *Ask a question and get the answer pulled from every article — no folder hunting.*
- **Colunas da Tabela:** `Name`, `KB gaps` (perguntas que os agentes nao souberam responder, com botao 1-clique para transformar em FAQ!), `Last updated`, `Created at`, `Actions`.
- **Fontes de Treinamento por Knowledge Base:**
  1. `Web Crawler` (URL unica, sitemap ou dominio completo com re-indexacao automatica — inclusive paginas publicadas pelo **`Turbo-Static`**!).
  2. `FAQ` (pares Pergunta/Resposta).
  3. `Rich Text / Articles` & `File Upload` (`PDF`, `DOCX`, `TXT`, `MD` armazenados no R2/S3 via `storage-service.ts`, chunking e busca semantica/hibrida).

#### Aba 5: `Agent Templates` (`/ai-agents/agent-templates`)
- **Estrutura Auditada:** Abas `Voice AI | Conversation AI`, busca `Search for agents...`, filtros laterais (`Categories`, `Use Cases`, `Business Niche`, `Pricing`, `Actions`, `Agent Contains`, `Who can install the app?`), cards com contador de instalacoes, autor, avaliacao, tag `Free` / `Paid` e instalacao em 1 clique na sub-conta.

#### Aba 6: `Content AI` (`/ai-agents/content-ai`)
- **Estrutura Auditada:**
  - `Content AI — Manage your AI generated content` + CTA `Upgrade to unlimited AI Employee plan`.
  - Abas: `Text` | `Image` (geracao de imagens respeitando rigorosamente Google Imagen / provedor configurado sem marcas d'agua).
  - KPIs: `Total words generated`, `Words/day`.
  - Filtros de origem: `All`, `Social Planner`, `Blog`, `Funnel`, `Website`, `Email`, `Conversation`.
  - Colunas: `Content`, `Date`, `Variation Count`, `Transaction ID`, `Total Words Count`, `Type`, `Action` (copiar, reutilizar, visualizar).

#### Aba 7: `Agent Logs` (`/ai-agents/agent-logs`)
- **Estrutura Auditada:**
  - `Agent Logs — View and manage agent activity logs.`
  - 3 Sub-visoes: `Sessions`, `Metrics`, `Monitor`.
  - Filtros: `Timestamp` (`1 month`, custom), `Add Filter`, seletor `7/9 Columns`, `Search logs`.
  - Colunas: `Agent name`, `Contact name`, `AI Product` (`Voice AI` | `Conversation AI` | `Managed Agent`), `Channel`, `Timestamp`, `Duration / Latency`, `Messages`, `Action` (abrir drawer com transcricao completa, chunks recuperados da Knowledge Base, tool calls executadas e custos de tokens).

#### Aba 8: `AI Usage` (`/ai-agents/ai-usage`)
- **Estrutura Auditada:**
  - Cards superiores: `Plan` (`Pay as you go` + `Upgrade plan`), `Usage this month ($0.00)`, `Spending limit` (`$0.00 of $150.00` + `Edit` + *Stops AI at the limit · Resets monthly*).
  - Bloco `Set up AI (0 of 3 live)` com checklists interativos:
    - `Conversation AI` (`3 of 4 steps done`)
    - `Voice AI` (`Recommended — 1 of 3 steps done`: `Create a voice agent`, `Make a test call`, `Answer your first real call`)
    - `Managed Agents` (`0 of 3 steps done`)
    - `ALSO TRY` (`Not tried yet`)
  - Grafico `Usage over time`: periodos `1d | 7d | 30d | 90d | Month | Custom`, metrica `Cost | Tokens | Events`, visualizacao `Bar | Line`.

---

## 3. Modulo `Marketing` (`/v2/location/:locationId/marketing/*`)

### 3.1. Barra Horizontal de Sub-Navegacao (`Top Sub-Nav` — 9 Abas Exatas Auditadas)
1. `Social Planner` (`/marketing/social-planner`)
2. `Emails` (`/marketing/emails/statistics` -> sub-abas `Statistics`, `Campaigns`, `Templates`)
3. `Snippets` (`/marketing/templates`)
4. `Countdown Timers` (`/marketing/countdown-timer`)
5. `Trigger Links` (`/marketing/trigger-links`)
6. `Affiliate Manager` (`/marketing/affiliate-manager` -> dropdown `Campaigns`, `Affiliates`, `Payouts`, `Media`, `Settings`)
7. `Brand Boards` (`/marketing/brand-boards`)
8. `Ad Manager` (`/marketing/ad-manager/home`)
9. `Prospecting` (`/marketing/prospecting`)

### 3.2. Detalhamento Funcional das 9 Abas
1. **`Social Planner`:** Conexao OAuth com Instagram, Facebook Pages/Groups, LinkedIn, Google Business Profile, TikTok, YouTube e Pinterest; visualizacao em Lista e Calendario Editorial; `New Post` com preview por rede, `Content AI`, `Watermark`, `First Comment`, `Approval Flow`, `CSV Bulk Upload`, `RSS Auto-Posting` e `Recurring Social Posts`.
2. **`Emails` (`Statistics`, `Campaigns`, `Templates`):**
   - `Statistics`: Taxas de `Sent`, `Delivered`, `Opened`, `Clicked`, `Bounced`, `Unsubscribed`, `Spam Complaints` por periodo (`Last 7 days`, `30 days`, custom).
   - `Campaigns`: Disparo imediato, agendado, `Batch Schedule` (lotes) ou `RSS Schedule`, testes A/B de assunto/conteudo e segmentacao por Smart Lists/Tags.
   - `Templates`: Construtor drag-and-drop de blocos de e-mail + modo HTML puro + botao **`Create with AI`** + 3 templates pre-instalados pelo onboarding.
3. **`Snippets` (`/marketing/templates`):** Pastas, `New Folder`, `New Snippet` (`Text` ou `Email`), abas `All Snippets | Folders`, colunas `Name`, `Body`, `Folder`, `Type`, `Date Updated` (sincronizado com `Conversations > Snippets`, incluindo os 2 snippets iniciais com `{{location.website}}` e `{{custom_values.*}}`).
4. **`Countdown Timers` (`/marketing/countdown-timer`):** Tipos `Fixed` (data/hora exata), `Recurring` (repete diariamente/semanalmente) e `Dynamic / Evergreen` (inicia quando o lead abre o e-mail ou entra no funil). Gera imagem GIF/SVG dinamica para e-mails e bloco nativo para paginas do **`Turbo-Static`**. Colunas `Name`, `Type`, `End Date/Duration`, `Created on`.
5. **`Trigger Links` (`/marketing/trigger-links`):** `New Folder`, `Add Link`, abas `Link | Folders | Analyze`, colunas `Name`, `Link URL`, `Link Key`, `Folder`, `Date Updated` (espelhado com `Conversations > Trigger Links`).
6. **`Affiliate Manager`:** Campanhas vinculadas a Funis/Sites do **Turbo-Static** e Produtos de `Payments`, comissao percentual ou fixa (1o nivel e sub-afiliados), cookie window (`30/60/90 dias`), portal do afiliado em `Memberships > Client Portal`, aprovacao e controle de `Payouts` + biblioteca de banners `Media`.
7. **`Brand Boards` (`/marketing/brand-boards`):**
   - Cabecalho auditado: `Brand Boards — Personalize your texts, colors, and other brand essentials` + botao `Global settings`.
   - 2 Abas: **`Design Kit`** (Logos claro/escuro/favicon, paleta de cores primaria/secundaria/acento/texto/fundo, tipografia de titulos e corpo — **sincronizado automaticamente com o `Turbo-Static` e `Payments > Payment Links`** via `POST /api/control/locations/:locationId/brand-board`) e **`Brand Voice`** (tom de voz, persona, palavras proibidas/preferidas injetadas automaticamente no `Content AI`, `Ask AI` e `AI Agents`).
8. **`Ad Manager`:** Conexao Meta Ads e Google Ads, criacao simplificada de campanhas de geracao de leads/conversao a partir de templates, vinculacao automatica de Lead Forms para `Contacts` + `Workflows` e relatorio de ROAS/CPL.
9. **`Prospecting`:** Busca local de empresas e geracao de relatorio automatizado de auditoria de presenca digital compartilhavel por link publico para prospeccao comercial.

---

## 4. Modulo `Sites` (`/v2/location/:locationId/funnels-websites/*`) — Arquitetura Integrada ao `Diegaosx/Turbo-Static`

### 4.1. Barra Horizontal de Sub-Navegacao (`Top Sub-Nav` — 13 Abas Exatas + Settings Auditadas)
1. `Funnels` (`/funnels-websites/funnels`)
2. `Websites` (`/funnels-websites/websites`)
3. `Stores` (`/funnels-websites/stores`)
4. `Webinars` (`/funnels-websites/webinars`)
5. `Analytics` (`/analytics`)
6. `Blogs` (`/blogs`)
7. `WordPress` (`/wordpress`)
8. `Client Portal` (`/funnels-websites/client-portal/dashboard`)
9. `Forms` (`/form-builder/main`)
10. `Surveys` (`/survey-builder/main`)
11. `Quizzes` (`/quiz-builder/main`)
12. `Chat Widget` (`/funnels-websites/chat-widget`)
13. `QR Codes` (`/qr-codes`)
14. `Settings` (`/settings/domain` — icone de engrenagem no canto direito levando a Dominios e URL Redirects)

### 4.2. Como Cada Aba do Modulo `Sites` se Conecta ao `Turbo-Static`

O frontend do `crm-alto-nivel` renderiza a navegacao superior, filtros, tabelas, pastinhas e modais **100% no layout do GoHighLevel v2**, delegando armazenamento de paginas, compilacao estatica, dominios/SSL, hospedagem publica, biblioteca de templates e o canvas visual de edicao ao microservico **`Turbo-Static`** atraves de `apps/api/src/services/turbo-static-bridge.ts`:

| Aba em `Sites` | Papel do `crm-alto-nivel` (UI GHL + Dados CRM) | Papel do Microservico `Turbo-Static` |
| :--- | :--- | :--- |
| **`Funnels`** | Lista/pastas (`Build with AI`, `+ New funnel`, `From Template`), detalhe interno do funil com as **6 abas internas GHL** (`Steps`, `Stats`, `Sales`, `Settings`, `Publishing`, `Security`), cartoes de Split Test A/B e faturamento real vindo de `Payments > Orders`. | Persiste funil/etapas/variantes (`TS-01`), clona templates multi-nicho (`TS-02`), abre o **Visual Page Builder embarcado via SSO** (`?embed=crm&view=funnel-step-editor`), compila HTML estatico ultra-rapido e aplica roteamento A/B + coleta de pageviews. |
| **`Websites`** | Lista/pastas (`Build with AI`, `+ New website`, `From Template`), paginas do site, associacao de dominio e configuracoes globais de SEO/Head/Body Tracking Code. | Gerencia paginas/temas/presets (`PagesManager` + `ThemeBuilderManager`), clonador de URL de referencia (`siteClonerService`), compilacao estatica e deploy/CDN. |
| **`Stores`** | Fonte unica da verdade para `Products`, `Variants`, `Collections`, `Inventory`, `Coupons`, `Shipping Profiles`, `Pickup in Store` e `Orders` (modulo `Payments`). | Renderiza a loja estatica publica de altissima velocidade (`site_kind = 'store'`), carrinho lateral, paginas de produto/colecao e checkout integrado (`TS-04`). |
| **`Webinars`** | Inscritos salvos como `Contacts` com tags de presenca (`Registered`, `Attended`, `Missed`, `Watched Replay`) disparando workflows de lembrete (24h, 1h, 15m). | Hospeda paginas de inscricao, sala `Live` ou `Evergreen / Just-in-Time` e revelacao sincronizada do bloco `Timed CTA Offer` (`TS-03`). |
| **`Analytics`** | Dashboard unificado de `Page Views`, `Unique Views`, `Opt-ins`, `Sales`, `Conversion Rate`, `Earnings per Page View` filtravel por Funnel, Website, Store e periodo. | Coleta telemetria leve (`< 2 KiB`) na borda/publicacao e transmite eventos agregados e atribuicao UTM para o CRM (`TS-04`). |
| **`Blogs`** | Gestao de autores, categorias, agendamentos editoriais e geracao de rascunhos via `Content AI`. | Compila posts estaticos otimizados para SEO/GEO, sitemap XML, RSS e paginacao (`PostsManager` + `staticBuilderService`). |
| **`WordPress`** | Gestao de sites WordPress externos/gerenciados, credenciais de sincronizacao, status SSL e insercao do plugin conector (chat widget, forms, funnels e tracking). | Suporte complementar a importacao/clonagem de sites WordPress para paginas estaticas de alta velocidade via `siteClonerService`. |
| **`Client Portal`** | Dashboard do Portal do Cliente, configuracao de `Domain Setup`, `Branding` (logo, cores, tela de login), `Branded Mobile App` e `Permissions` (Cursos, Comunidades, Afiliados, Faturas/Contratos). | Fornece provisionamento DNS/SSL via `customDomainService` / Cloudflare OAuth quando o cliente usa dominio customizado. |
| **`Forms`** | Abas `Builder`, `Analyze`, `Submissions`; toda submissao cria/atualiza `Contact` (incluindo `Custom Fields` e anexos) e dispara trigger `Form Submitted` nos `Workflows`. | Motor de formularios (`CustomFormRecord` com Cloudflare Turnstile e embed universal) + Builder embarcado (`TS-05`) e webhook assinado `form.submitted` (`TS-04`). |
| **`Surveys`** | Abas `Builder`, `Analyze`, `Submissions`; mapeia respostas para campos do contato e dispara trigger `Survey Submitted` (incluindo flag `Disqualified`). | Motor de slides condicionais (`TS-03`), logica de salto/desqualificacao, analytics de abandono por slide e webhook `survey.submitted`. |
| **`Quizzes`** | Abas `All quizzes`, `Submissions`, `Settings`, `Create quiz` (auditado ao vivo: *Turn curious visitors into qualified, scored leads*); salva score/categoria no `Contact` e dispara `Quiz Submitted`. | Motor `SiteQuizRecord` com pontuacao por categoria, tela de resultado personalizada instantanea, Builder embarcado e webhook `quiz.submitted`. |
| **`Chat Widget`** | Abas de configuracao, preview ao vivo dos **5 modos** (`All-in-One`, `SMS/Email`, `Live Chat`, `WhatsApp`, `Voice AI`) e recepcao imediata das conversas na Inbox de `Conversations`. | Empacotador do script `<script>` ultra-leve (`chatWidgetAssets.ts` evoluido em `TS-04`) com customizacao visual e bridge em tempo real para `Conversations`. |
| **`QR Codes`** | Pastas, criacao rapida vinculada a qualquer Funnel/Site/Payment Link/Review Link/Form/SMS/Call/Email, **criacao em massa via CSV (`Bulk QR codes`)**, metricas de leituras totais/unicas por tipo e periodo e trigger `QR Code Scanned`. | Gerador vetorial SVG/PNG customizado com logo/cores, importador CSV em lote e redirecionador dinamico `/q/:shortCode` (`TS-03`). |
| **`Settings` (`Domains & URL Redirects`)** | Interface unificada em `Sites > Settings` e `Settings > Domains & URL Redirects` (adicao de dominio, instrucoes A/CNAME, status SSL e CRUD de redirects `301/302`). | Execucao real de DNS/SSL via `customDomainService.ts` + `cloudflareService.ts` e aplicacao nativa de `SiteRedirectRule` na publicacao. |

### 4.3. Fluxo de Abertura do Visual Builder (Experiencia 100% Nativa)
1. Usuario clica em **`Edit`** em um Funnel Step, Website Page, Blog Post, Form, Survey, Quiz, Chat Widget ou QR Code dentro do **`crm-alto-nivel`**.
2. O backend `crm-alto-nivel` (`apps/api/src/services/turbo-static-bridge.ts`) chama `POST ${TURBO_STATIC_BASE_URL}/api/control/sites/${turboSiteId}/sso` com header `X-Control-Key` enviando `{ location_id, user_id, locale, target_view, entity_id, embed: 'crm' }`.
3. O frontend `crm-alto-nivel` monta o container fullscreen do builder apontando para `redirect_url` (`?embed=crm&hide_chrome=1&locale=<pt-BR|es|en>`).
4. Ao salvar ou publicar no `Turbo-Static`, o evento `window.postMessage({ type: 'TURBO_PUBLISHED', ... })` atualiza instantaneamente a thumbnail, status e URL publica no `crm-alto-nivel` e registra a acao em `audit_logs`.
