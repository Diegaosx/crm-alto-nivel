# Especificacao 01 — Agency View, SaaS Mode, Snapshots, Reselling e Agency Settings

## 1. Visao Geral e Controle de Acesso (RBAC de Agencia)

A **Agency View** (`/v2/agency/*` e rotas raiz de agencia) e o painel mestre da operacao multi-tenant e White-Label SaaS do **CRM Alto Nivel**, acessado ao clicar em **`Switch to Agency View`** dentro do `Location Switcher` no topo da sidebar esquerda.

- **Papeis Autorizados (`AgencyRole`):**
  - `AGENCY_OWNER`: Acesso irrestrito a todos os 20 modulos da sidebar de agencia e todas as 21 telas de `Agency Settings`, incluindo `Billing`, `Stripe Connect`, `Reselling`, `Security` e exclusao definitiva de sub-contas.
  - `AGENCY_ADMIN`: Acesso administrativo completo exceto transferencia de propriedade da agencia e encerramento de assinatura principal (configuravel por permissao granular).
  - `AGENCY_USER`: Acesso restrito apenas as sub-contas atribuidas (`assigned_locations`) e aos modulos liberados pelo administrador da agencia.
- **Isolamento criptografico e auditoria Kore-Base:**
  - Toda troca de contexto entre `Agency View` e uma `Sub-Account` (`/v2/location/:locationId/*`), bem como toda acao `Login As` (impersonacao), registra evento imutavel em `audit_logs` com `actor_user_id`, `impersonated_user_id`, `agency_id`, `location_id`, `ip_hash` e `user_agent`.
  - Credenciais de provedores White-Label da agencia (Stripe Connect, Twilio/Telefonia, Mailgun/SES/SMTP, OAuth Marketplace e `DASHBOARD_CONTROL_KEY` do microservico **Turbo-Static**) sao cifradas em repouso com `encryptSecretAtRest` (`AES-256-GCM`) via `apps/api/src/security/crypto-shield.ts`.

---

## 2. Anatomia da Sidebar Esquerda da Agency View (20 Modulos + Settings)

Auditada diretamente na conta de referencia GoHighLevel v2, a sidebar escura (`#1e2430`, colapsavel `224px <-> 56px`) na visao de agencia apresenta no topo o seletor **`Click here to switch`** (para buscar e entrar instantaneamente em qualquer sub-conta), seguido exatamente pelos **20 itens de menu** abaixo e o rodape fixo **`Settings`**:

| Ordem | Rotulo Exato no Menu | Badge | Rota Original GHL | Rota Equivalente no CRM Alto Nivel |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `Holiday Promos` | `New` | `/holiday-promos` | `/v2/agency/promos` |
| 2 | `AI Suite` | `New` | `/ai-suite` | `/v2/agency/ai-suite` |
| 3 | `Ask AI` (Agency) | — | `/ask-ai-agency` | `/v2/agency/ask-ai` |
| 4 | `Launchpad` | — | `/agency_launchpad` | `/v2/agency/launchpad` |
| 5 | `Agency Dashboard` | — | `/agency_dashboard` | `/v2/agency/dashboard` |
| 6 | `Prospecting` | — | `/prospecting` | `/v2/agency/prospecting` |
| 7 | `Sub-Accounts` | — | `/accounts` | `/v2/agency/accounts` |
| 8 | `Account Snapshots` | — | `/snapshots` | `/v2/agency/snapshots` |
| 9 | `Reselling` | — | `/reselling` | `/v2/agency/reselling` |
| 10 | `Add-Ons` | — | `/marketplace` | `/v2/agency/add-ons` |
| 11 | `Affiliate Portal` | — | `/affiliate_portal/terms-and-conditions` | `/v2/agency/affiliate-portal` |
| 12 | `Template Library` | — | `/template-library-admin` | `/v2/agency/template-library` |
| 13 | `Partners` | — | `/partners` | `/v2/agency/partners` |
| 14 | `University` | — | `/university` | `/v2/agency/university` |
| 15 | `SaaS Education` | — | `/saas_education` | `/v2/agency/saas-education` |
| 16 | `GHL Swag` (Brand Store) | — | `/ghl-swag` | `/v2/agency/brand-store` |
| 17 | `Ideas` (Roadmap & Feedback) | — | `/ideas` | `/v2/agency/ideas` |
| 18 | `Mobile App` | — | `/mobile-app-customiser` | `/v2/agency/mobile-app` |
| 19 | `Desktop App` | — | `/desktop-whitelabel-app` | `/v2/agency/desktop-app` |
| 20 | `App Marketplace` | — | `/integration` | `/v2/agency/marketplace` |
| Footer | `Settings` | — | `/settings/profile` -> `/settings/*` | `/v2/agency/settings/*` |

---

## 3. Especificacao Detalhada dos 20 Modulos da Agency View

### 3.1. `Holiday Promos` / Campanhas Sazonais SaaS (`/v2/agency/promos`)
- Central de ofertas promocionais e pacotes sazonais para upgrade de planos SaaS, bundles de creditos de IA e campanhas prontas que a agencia pode ativar ou replicar para suas sub-contas.
- Cards de campanha com cronometro regressivo, termos da oferta, botao de ativacao em 1 clique e preview do pacote promocional.

### 3.2. `AI Suite` [New] (`/v2/agency/ai-suite`)
- **Subtitulo:** *Monitor AI usage, manage limits, and review AI Employee plans across your agency.*
- **3 Sub-abas Superiores Exatas:**
  1. `Plans & Limits`:
     - Banner superior: *Bring AI Assistants to your sub-account teams — Give all admins and users in a subscribed sub-account included usage for Ask AI, AI Studio and Creator Studio. Usage is subject to fair-use limits.*
     - Barra de ferramentas: `Search by sub-account name`, `Filters`, botao `Free AI`, botao `Edit defaults` (definir limite mensal padrao em USD/BRL para novas sub-contas, ex.: `$150.00 Spending limit`), botao `Refresh`.
     - Tabela paginada (`Rows per page: 10/25/50`):
       - `Sub-account` (avatar de iniciais + nome + ID)
       - `Plan` (`Pay Per Use` | `AI Employee Unlimited`)
       - `Charged to` (`Agency - Not rebilled` | `Sub-account Wallet - Rebilled with markup`)
       - `Usage` (`$0.00 Spend`)
       - `Limit` (`$150.00 Spending limit`, editavel inline ou por modal com alerta em 80% e bloqueio/auto-topup em 100%)
       - Acao `Upgrade plan` / `Manage limit`.
  2. `Usage Dashboard`:
     - Graficos de consumo consolidado de tokens (`llm-gateway.ts`), minutos de `Voice AI`, mensagens de `Conversation AI`, geracoes de `Content AI` e `AI Studio`, filtrados por periodo e sub-conta.
  3. `AI Setup`:
     - Configuracao de provedores padrao de LLM da agencia, politicas de fair-use, fallback de modelo e margem de rebilling padrao para uso de IA.

### 3.3. `Ask AI` — Copiloto de Agencia (`/v2/agency/ask-ai`)
- Interface dedicada de chat com IA em escopo de agencia:
  - Coluna esquerda retratil: `Chats`, botao `New chat`, lista `Recents` e avatar do administrador na base.
  - Area central: *Start your first AI chat — Ask for insights, create content, or solve problems faster with AI.*
  - **Mencao `@` de Sub-contas:** Campo de prompt `Ask anything, or type @ to bring in a sub-account`. Ao digitar `@`, abre autocomplete listando as sub-contas da agencia para consultar metricas cruzadas, diagnosticar workflows com erro, criar sub-conta, aplicar snapshot ou ajustar limites.
  - Toggle de seguranca obrigatorio abaixo do input: **`Ask before changes`** (quando ativo, qualquer tool call mutavel exige confirmacao explicita do administrador antes de executar).

### 3.4. `Launchpad` (`/v2/agency/launchpad`)
- Checklist guiado de ativacao da agencia com barra percentual (`Your Foundational setup Progress — 10%`) dividida em **3 grupos de progresso**:
  1. `Foundational setup`:
     - `Import your HubSpot data` (*Skip the manual setup. Bring your existing contacts, pipelines, and notes over...* + `Watch the Tutorial` + CTA `Import your HubSpot data`)
     - `Add a brand logo` (*Upload your agency's logo to personalise your platform & reinforce your brand identity*)
     - `Set up API domain` (*Strengthens your brand, improves email deliverability, and ensures seamless integrations*)
     - `Set up white-label domain` (*Customize your platform with your domain to replace default URLs*)
     - `Setup email services` (*Set up email services at the agency level*)
  2. `Lead generation`:
     - Criar primeira sub-conta da propria agencia, publicar funil comercial da agencia via **Turbo-Static** e ativar widget de chat/agendamento.
  3. `Brand & billing`:
     - Conectar Stripe Connect para cobranca recorrente SaaS, configurar planos no SaaS Configurator / Reselling e convidar membros da equipe.

### 3.5. `Agency Dashboard` (`/v2/agency/dashboard`)
- **Estado Inicial (Sem Gateway Conectado):** Card central `Connect Stripe to get started — Please connect your Stripe account to view business KPIs` + botao primario `Connect Stripe`.
- **Estado Conectado (KPIs SaaS e Rebilling em Tempo Real):**
  - Cards superiores: `Active Sub-Accounts`, `Net MRR (Monthly Recurring Revenue)`, `Rebilling Profit (Telephony + Email + AI)`, `New Trials (Last 30 days)`, `Churn Rate`.
  - Grafico temporal de evolucao de receita (Assinaturas SaaS vs Uso/Wallet Rebilling).
  - Tabela de ultimas transacoes e sub-contas com saldo baixo ou pagamento pendente.

### 3.6. `Prospecting` (`/v2/agency/prospecting`)
- Ferramenta B2B para a agencia encontrar potenciais clientes locais por palavra-chave e localizacao (cidade/raio), gerar automaticamente o **Marketing Audit Report** (presenca web, SEO, mobile speed, Google Business Profile, reviews, chat widget, redes sociais) e converter o prospect em Lead/Sub-conta em 1 clique.

### 3.7. `Sub-Accounts` (`/v2/agency/accounts`)
- Gerenciador central de todos os clientes (`locations`) da agencia:
  - Barra superior: Busca por nome/dominio/ID/telefone, filtros por status (`Active`, `Paused/Suspended`, `SaaS Mode Enabled`, `Snapshot`), ordenacao, alternador Cards <-> Tabela e botao primario **`+ Create Sub-Account`**.
  - Fluxo **`+ Create Sub-Account`**:
    1. Escolher tipo de conta (`Regular Account` ou `SaaS Account`) e selecionar um **Snapshot** (em branco, snapshot proprio da agencia ou template de nicho).
    2. Buscar empresa no Google Places ou preencher manualmente (`First Name`, `Last Name`, `Email`, `Business Name`, `Street Address`, `City`, `State`, `Postal Code`, `Country`, `Website`, `Time Zone`, `Phone`).
    3. Ao salvar: cria registro em `locations`, carteira inicial em `wallets`, provisiona um container/projeto dedicado ou vinculado no **Turbo-Static** (`POST /api/control/sites` caso o snapshot inclua funis/sites) e instala todos os ativos do snapshot selecionado.
  - Acoes por sub-conta (`...`): `Switch to Sub-Account`, `Manage Client` (limites, SaaS toggle, rebilling, permissoes de features, Twilio/Email overrides), `Load Snapshot`, `Pause Sub-Account`, `Export Data`, `Delete Sub-Account` (protegido por 2FA/confirmacao de seguranca).

### 3.8. `Account Snapshots` (`/v2/agency/snapshots`)
- **4 Abas Superiores Exatas:**
  1. `My snapshots`
  2. `Imported snapshots`
  3. `Shared snapshots`
  4. `Snapshot templates`
- **Operacoes Completas de Snapshot (`Create`, `Refresh`, `Load`, `Share`, `Import`):**
  - **`Create snapshot`**: Seleciona uma sub-conta de origem e permite escolher granularmente quais dos **17 grupos de ativos** incluir (Calendars, Custom Fields, Custom Values, Tags, Pipelines, Workflows, Email/SMS Templates, Forms/Surveys/Quizzes, Funnels & Websites via **Turbo-Static** snapshot manifest, Conversation AI, Voice AI, Knowledge Bases, Brand Boards, Memberships/Courses, Custom Objects, Dashboards, Review Settings).
  - **`Refresh snapshot`**: Atualiza a versao do snapshot a partir da sub-conta mestre com diff dos ativos alterados.
  - **`Load snapshot` (Push to Sub-Accounts)**: Empurra o snapshot para 1 ou multiplas sub-contas com resolucao de conflitos (`Overwrite`, `Skip existing`, `Create copy`). Quando o snapshot contem `Funnels & Websites`, aciona a API do **Turbo-Static** para clonar os templates/funis diretamente na sub-conta destino.
  - **`Share a snapshot`**: Gera link/token criptografado (`One-time share link`, `Permanent share link`, `Agency-restricted link`, `IP-protected link` assinado via `crypto-shield.ts`).
  - **`Import a snapshot`**: Importa pacote via link ou ID de snapshot compartilhado.

### 3.9. `Reselling` & SaaS Configurator (`/v2/agency/reselling`)
- **3 Sub-abas Superiores Exatas Auditadas:**
  1. `Subscription`:
     - Configurador de Planos SaaS (ex.: `$97 Starter`, `$297 Unlimited`, `$497 SaaS Pro`) com recursos liberados por plano, periodo de trial, Snapshot automatico pos-checkout e **Rebilling Markup Slider** (`1.0x` a `10.0x`) para revenda de add-ons mensais.
     - Cards individuais de revenda de assinatura por produto auditados:
       - `Ad Manager` (`Your Price $`, `Your Customer's Price $`, `Your Profit $`, `Sub Account Management: Enabled / Disabled`, botao `Manage`, `Save Changes`)
       - `AI Employee` (`AI Employee Unlimited — Product Plan Price $97/month`, revenda com acesso ilimitado a Voice AI, Conversation AI, Reviews AI, Content AI e Workflow AI)
       - `Branded Client Portal Mobile App`
       - `Listings` (sincronizacao de diretorios locais)
       - `Prospecting`
       - `SEO`
       - `WhatsApp` (assinatura mensal de canal WhatsApp para o cliente final)
       - `WordPress` / Hospedagem gerenciada
       - `Workflow Pro` (execucoes premium de automacao)
  2. `Usage`:
     - Configuracao de markup de consumo variavel debitado da Wallet das sub-contas: `Phone & SMS` (Twilio/Telefonia), `Email` (por 1.000 envios + verificacao de e-mail), `AI Usage` (por 1k tokens / minuto de voz), `Workflow Premium Actions` e `Reviews AI`.
  3. `Marketplace`:
     - Revenda com margem configuravel de aplicativos instalados do `App Marketplace` para as sub-contas.

### 3.10. `Add-Ons` (`/v2/agency/add-ons`)
- Catalogo de upgrades White-Label e Compliance para escalar a agencia (auditado no DOM):
  - Secao `Custom branding`:
    - `White-label Integration App` (conector Zapier/Make/n8n com a marca da agencia — ex.: `$50/mo`)
    - `Whitelabel mobile app` (app iOS & Android nas lojas com login, paleta de cores, reordenacao/ocultacao de modulos nativos e modulos customizados por URL — ex.: `$497/mo`)
  - Secao `Medical & Data Compliance`:
    - `HIPAA / LGPD High-Security Compliance` (criptografia adicional de campos PHI/PII via `crypto-shield.ts`, logs estendidos de acesso a prontuarios/contatos, BAA e expiracao estrita de sessao — ex.: `$297/mo`)
  - Secao `Support & Priority Setup`:
    - Pacotes de suporte dedicado e onboarding assistido.

### 3.11. `Affiliate Portal` (`/v2/agency/affiliate-portal`)
- Portal do programa de afiliados da plataforma com 5 sub-abas:
  1. `Promoter Reports` (cliques, trials, assinantes ativos, comissoes pendentes e aprovadas, link de indicacao rastreavel)
  2. `Payment Details` (dados bancarios/PIX/PayPal/Stripe para recebimento)
  3. `Payment History`
  4. `Invoice History`
  5. `About` / `Terms and Conditions`.

### 3.12. `Template Library` — Integrado Nativamente ao **Turbo-Static** (`/v2/agency/template-library`)
- **Cabecalho Auditado:** `Template library | Admin` + botao primario **`Create template`**.
- **4 Abas Superiores Exatas:** `All templates`, `My templates`, `Shared with me`, `Marketplace`.
- **Sidebar Esquerda de Filtros:**
  - `Browse categories`: `Automotive`, `Beauty & Fashion`, `Business, Coaching, & Consulting`, `Creative`, `Financial`, `Health & Wellness`, `Home Services`, `Legal`, `Medical & Dental`, `Real Estate`, `Restaurant & Hospitality`, `Technology & SaaS` (+ `Show more` com contadores por nicho).
  - Filtros expansivos: `Types` (`Funnels`, `Websites`, `Emails`, `Forms`, `Surveys`, `Quizzes`, `Social Posts`, `Workflows`, `Dashboards`), `Tags`, `Status` (`Published`, `Draft`, `Hidden from Sub-Accounts`), `Created by`, `Colors`.
- **Grade Principal:** Busca `Search templates`, ordenacao (`Default`, `Recently added`, `Most popular`), cards com miniatura de alta resolucao, titulo, contador de clones, botao **`Preview`** (desktop/tablet/mobile ao vivo) e menu de acoes (editar template mestre, clonar para sub-conta, ocultar/exibir na biblioteca das sub-contas).
- **Arquitetura com Turbo-Static:**
  - Todos os templates dos tipos `Funnels`, `Websites`, `Stores`, `Webinars`, `Blogs`, `Forms`, `Surveys` e `Quizzes` sao servidos e versionados pelo microservico **`Diegaosx/Turbo-Static`** atraves dos endpoints `/api/control/templates` (sincronizados via `turbo-static-bridge.ts`).
  - Quando a agencia clica em `Create template` para um Funil ou Site, o CRM provisiona um `master_site` de template no **Turbo-Static** e abre o builder visual embarcado via SSO (`?embed=crm&locale=<pt-BR|es|en>`).

### 3.13. `Partners` (`/v2/agency/partners`)
- Diretorio de parceiros certificados, especialistas de implementacao, desenvolvedores de apps e integradores homologados (com filtros por especialidade, idioma, faixa de preco e avaliacao).

### 3.14. `University` (`/v2/agency/university`) & 3.15. `SaaS Education` (`/v2/agency/saas-education`)
- `University`: Academia interna de treinamentos, playbooks de implementacao, replays de eventos e certificacoes para a equipe da agencia.
- `SaaS Education`: Trilhas especificas de estruturacao, precificacao, vendas e retencao de clientes no modelo White-Label SaaS.

### 3.16. `GHL Swag` / `Brand Store` (`/v2/agency/brand-store`)
- Vitrine de materiais promocionais, kits de boas-vindas e merchandising corporativo (customizavel ou ocultavel no modo White-Label da agencia).

### 3.17. `Ideas` — Roadmap, Feedback & Changelog Board (`/v2/agency/ideas`)
- Portal integrado de sugestoes de funcionalidades, votacao (`Upvotes`), Roadmap publico (`Planned`, `In Progress`, `Complete`) e `Changelog`, organizado por quadros de modulos (`Ad Reporting & Attribution`, `APIs`, `App Marketplace`, `Ad Manager`, `Automations`, `AI Employee`, `Voice AI`, `Conversation AI`, `Content AI`, `Blog`, `Bulk Actions`, `Calendar`, `Call Tracking`, `Client Portal`, `Communities`, `Company Object`, `Conversations`, `Certificates`, `Contacts`, etc.) com busca `Ctrl+K`.

### 3.18. `Mobile App` (`/v2/agency/mobile-app`)
- Customizador White-Label do aplicativo mobile / PWA instalavel da agencia:
  - Nome do app, icone (`1024x1024`), splash screen, paleta de cores primaria/secundaria, visibilidade e ordem dos modulos na barra inferior mobile, adicao de abas customizadas por URL e geracao automatica de manifesto PWA White-Label + QR Code de download.

### 3.19. `Desktop App` (`/v2/agency/desktop-app`)
- **Tela Auditada Verbatim (`Desktop app configuration`):**
  - *Fill in the details below. Hover over any field to see where it appears in the preview.*
  - **Secao `Theme`:** *Choose a preset or customize individual colors.*
    - `Quick presets` (9 botoes): `GHL Blue`, `Ocean`, `Emerald`, `Slate`, `Rose`, `Amber`, `Violet`, `Minimal`, `Custom`.
    - Seletores HEX individuais: `Background color`, `Text color`, `Button color`, `Button text color`.
  - **Campos e Uploads com Validacao de Dimensao:**
    - `App icon *` (`Cropped to 1024 x 1024`, drag-and-drop)
    - `App name *` (`0/50`, *Shown in the title bar and sign-in button*, ex.: *My Business App*)
    - `Title *` (`0/150`, *Large heading on the login screen*, ex.: *All the sales & marketing tools you need, under one roof*)
    - `Subtitle *` (`0/200`, *Text below the title on the login screen*)
    - `App full logo` (`Scaled to 512 x 128`)
    - `Background image` (`3840 x 2160`)
    - `Image placeholder` (`600 x 800`)
  - **Coluna Direita:** `Live preview` interativo em tempo real da janela desktop + aba `Status` de compilacao/publicacao do empacotador Desktop PWA/Electron White-Label.

### 3.20. `App Marketplace` — Escopo Agencia (`/v2/agency/marketplace`)
- **7 Sub-abas Auditadas:** `All Apps`, `Installed Apps`, `App Reselling`, `Earnings`, `Support Tickets`, `Templates`, `Collections`.
- Filtros laterais por `Categories`, `App Contains` (Workflow Actions/Triggers, Conversation Providers, Custom Pages, Payment Providers), `Business Niche`, `Built By`, `Pricing`, `Who is the target user?` e `Who can install the app?` (Agency vs Sub-account), com instalacao em massa nas sub-contas e configuracao de preco de revenda (`WL`).

---

## 4. As 21 Telas de `Agency Settings` (Auditadas no DOM Real de `/settings/*`)

Ao clicar em `Settings` no rodape da Agency View, a sidebar esquerda muda para o menu dedicado de configuracoes da agencia (com botao `<- Go Back` no topo), contendo **todas as 21 rotas oficiais extraidas do DOM**:

| # | Item da Sidebar Agency Settings | Rota Original GHL | Funcionalidades, Campos e Controles Exatos |
| :--- | :--- | :--- | :--- |
| 1 | `My Profile` | `/settings/profile` (`/settings/users/me`) | Abas `General` e `Security`; `Profile image` (`512x512 px`, max `2.5 MB`), `First Name *`, `Last Name *`, `Email *`, `Phone`, `Extension`, `Platform Language` (`pt-BR`, `es`, `en`), alteracao de senha (`scrypt`) e MFA/TOTP (`crypto-shield.ts`). |
| 2 | `Company` | `/settings/company` | `Agency Logo`, `Company Name`, `Company Email`, `Company Phone`, `Company Website`, `White-Label Domain` (`app.suaagencia.com`), `API Domain` (`msgsndr` equivalente), `Terms & Conditions URL`, `Privacy Policy URL`, endereco fisico, fuso horario, **`Custom CSS`** e **`Custom JavaScript`** injetaveis no tema White-Label, toggles de privacidade e ocultacao de marcas. |
| 3 | `Team` | `/settings/users` | Lista completa de usuarios da agencia e das sub-contas; busca, filtro por papel (`Agency Admin`, `Agency User`, `Account Admin`, `Account User`), criacao/edicao de membros, permissoes granulares por modulo, atribuicao a multiplas sub-contas e 2FA. |
| 4 | `Billing` | `/settings/billing` | Plano da agencia, creditos globais de comunicacao/IA (`Agency Wallet` + `Auto-Recharge`), cartoes/metodos de pagamento, historico de faturas PDF e extrato de consumo consolidado. |
| 5 | `Stripe` | `/settings/stripe` | Conexao Stripe Connect da agencia (OAuth / Secret Keys cifradas via `crypto-shield.ts`) para faturar assinaturas do `SaaS Configurator` e rebilling automatico das sub-contas. |
| 6 | `Reselling` (Atalho) | `/reselling` | Redireciona/sincroniza com o painel de markups de `Subscription`, `Usage` e `Marketplace`. |
| 7 | `Compliance` | `/settings/compliance` | Politicas de conformidade da agencia (HIPAA, GDPR, LGPD, TCPA, DPO contact, retencao de logs e termos obrigatorios de aceite para sub-contas). |
| 8 | `Phone Integration` | `/settings/phone_integration` | Configuracao do provedor telefonico mestre (LeadConnector/Twilio Account SID & Auth Token cifrados ou sub-accounts Twilio individuais por location), rebilling de telefonia/SMS e A2P 10DLC status. |
| 9 | `Email Services` | `/settings/email_services` | Configuracao do provedor mestre de e-mail da agencia (LeadConnector Email / Mailgun / Amazon SES / Resend / SMTP), dominios dedicados de envio da agencia, verificacao DNS (SPF/DKIM/DMARC) e rebilling por volume. |
| 10 | `System Emails` (`Default Emails`) | `/settings/default_emails` | Customizacao White-Label dos templates transacionais enviados pela plataforma (`Welcome New User`, `Forgot Password`, `2FA Verification Code`, `Invoice / Payment Failed`, `New Sub-Account Created`, `Snapshot Loaded`) usando `mail-service.ts`. |
| 11 | `Announcements` | `/settings/announcements` | Criador de comunicados internos da agencia (banners de topo, popups ou itens no drawer `What's New / Changelog`) segmentados para todas ou determinadas sub-contas/papeis. |
| 12 | `Custom Menu Links` | `/settings/custom_menu_link` | Criacao de itens extras na sidebar esquerda das sub-contas (ou da agencia): icone, titulo, URL com variaveis dinamicas (`{{location.id}}`, `{{user.email}}`), modo de abertura (`Iframe inside platform`, `New Tab`, `Current Window`) e visibilidade por sub-conta ou plano SaaS. |
| 13 | `Affiliate` | `/settings/affiliate` | Configuracoes de rastreamento de afiliado da agencia e webhooks de conversao SaaS. |
| 14 | `API Keys` | `/settings/api_key` | Gerenciamento de chaves de API de Agencia (`kb_agency_live_*` geradas com `crypto-shield.ts`, exibidas uma unica vez, com rotacao e revogacao instantanea). |
| 15 | `Private Integrations` | `/settings/private-integrations` | Tokens privados OAuth/Bearer de Agencia com escopos finos (`locations.readonly`, `locations.write`, `snapshots.readonly`, `snapshots.write`, `users.write`, `billing.readonly`, `turbostatic.manage`) e log de uso por token. |
| 16 | `Audit Logs` | `/settings/audit/logs` | Visualizador global da tabela imutavel `audit_logs` em nivel de agencia: filtro por sub-conta, usuario, modulo, tipo de evento (`Created`, `Updated`, `Deleted`, `Login`, `Login As`, `API Key`), data/hora e diff JSON antes/depois. |
| 17 | `Security` | `/settings/security` | Politicas globais de seguranca herdadas do Kore-Base: obrigatoriedade de 2FA/TOTP para todos os admins, tempo maximo de sessao, bloqueio de IPs suspeitos, restricao por pais/IP allowlist e SSO SAML/OIDC corporativo. |
| 18 | `Labs` | `/settings/labs` | Controle de feature flags Beta em nivel de agencia (ativar para todas as sub-contas, apenas sub-contas selecionadas ou desativar globalmente, com data de auto-ativacao). |
| 19 | `Media Storage Usage` | `/settings/media-storage-usage` | Painel de monitoramento de uso de armazenamento R2/S3 (`storage-service.ts` + midias do **Turbo-Static**) discriminado por sub-conta, tipo de arquivo (imagens, videos, documentos, gravacoes de chamada) e cotas por plano. |
| 20 | `Workflow Settings` | `/settings/workflow-settings` | Politicas globais de execucao de workflows da agencia (alertas de erro por e-mail/webhook, limites de concorrencia por sub-conta na fila BullMQ `queue-cache.ts` e protecao anti-loop). |
| 21 | `Reviews in Conversation` | `/settings/reviews-in-conversation` | Toggle e regras em nivel de agencia para injetar avaliacoes recebidas (Google/Facebook) diretamente como threads respondiveis dentro de `Conversations` nas sub-contas. |
