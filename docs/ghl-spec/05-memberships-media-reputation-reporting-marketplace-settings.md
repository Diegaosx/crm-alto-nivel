# Especificacao 05 — Memberships, Media Storage, Reputation (8 Abas + 9 Sub-telas), Reporting (7 Abas), App Marketplace e Sub-Account Settings (22 Telas)

Todos os modulos de retencao, conteudo, reputacao, analytics, extensibilidade e administracao de sub-conta (`/v2/location/:locationId/*`) foram auditados ao vivo na conta de referencia GoHighLevel v2 (`diAa14bSgnmqrh5gxEml`) e estao detalhados abaixo para implementacao 100% fiel sobre o **Kore-Base** nos idiomas `pt-BR`, `es` e `en`.

---

## 1. Modulo `Memberships` (`/v2/location/:locationId/memberships/*`)

### 1.1. Barra Horizontal de Sub-Navegacao (`Top Sub-Nav` — 5 Abas Exatas Auditadas)
1. `Client Portal` (`/memberships/client-portal/client-portal-ai` — dropdown: `Dashboard`, `Domain Setup`, `Branding`, `Settings`, `Branded Mobile App`)
2. `Courses` (`/memberships/courses/dashboard-v2` — dropdown: `Dashboard`, `Products`, `Offers`, `Analytics`, `Settings`)
3. `Communities` (`/memberships/communities/groups` — dropdown: `Groups`, `Settings`)
4. `Credentials` (`/memberships/certificates` — `Certificates` e `Badges`)
5. `Gokollab Marketplace` [New] (`/memberships/gokollab`)

### 1.2. Detalhamento Funcional das 5 Abas
1. **`Client Portal` (Auditado Verbatim):**
   - Portal unificado protegido por senha ou Magic Link onde o cliente final acessa cursos, comunidades, painel de afiliado e faturas/contratos.
   - Controles auditados: `Client portal URL` (subdominio padrao ou dominio customizado provisionado via **Turbo-Static** DNS/SSL), KPIs `Invited` e `Users`, acoes rapidas **`Generate magic link` (`Generate`)**, **`Invite to client portal` (`Invite`)**, **`Send login email` (`Send`)** e **`Client Portal App`** (PWA/mobile white-label).
2. **`Courses` (Auditado Verbatim):**
   - `Dashboard`: Saudacao `Welcome!`, seletor de periodo (`Last 30 days`), banner de dados de demonstracao com botoes `Create Course` e `Clear Sample Data`, comparativo de desempenho entre cursos, KPIs **`Revenue Generated`**, **`Total Checkouts`**, **`Upsell Conversions`**, **`Average Order Value`**, **`AOV per User`**, **`Highest Order Value`**, grafico **`Course Progress Funnel`** (`Go to Funnel`) e card `Quick Help` (`Getting Started - Launch a Course`).
   - `Products`: Construtor de cursos com categorias/modulos, subcategorias, aulas (video hospedado no R2/S3 via `storage-service.ts`, texto rich-text, arquivos para download, quizzes/provas e drip schedule por dias apos matricula), temas (`Classic`, `Neo`, `Marathon`), comentarios por aula e preview do aluno.
   - `Offers`: Ofertas gratuitas ou pagas integradas a `Payments > Products`, checkout proprio, 1-click upsell e liberacao automatica via `Workflows > Grant Course Offer`.
   - `Analytics`: Progresso por aluno, conclusao por aula, notas em avaliacoes e retencao.
   - `Settings`: Site Details (subdominio, logo, favicon, SEO), Custom Domains, Email Settings (boas-vindas e drip), App Settings.
3. **`Communities`:**
   - Criacao de grupos privados/publicos ou pagos, canais tematicos, feed estilo rede social (posts, midias, enquetes, comentarios, reacoes), **Gamificacao** (pontos por engajamento, niveis configuraveis e `Leaderboard`), aba `Learning` (cursos embutidos no grupo), `Events` e moderacao de membros.
4. **`Credentials`:**
   - Construtor visual de **Certificados** (PDF com QR Code de autenticidade e URL publica de verificacao `/verify/certificate/:code`) e **Badges Digitais**, emitidos automaticamente na conclusao de um curso ou via acao de Workflow (`Issue Certificate`).
5. **`Gokollab Marketplace` [New]:**
   - Diretorio publico opcional para descoberta, vitrine e inscricao em comunidades e cursos publicados pela sub-conta.

---

## 2. Modulo `Media Storage` (`/v2/location/:locationId/media-storage`)

Biblioteca central de ativos digitais da sub-conta integrada ao **`storage-service.ts`** (Cloudflare R2 / AWS S3 SigV4 com validacao estrita de magic bytes via `crypto-shield.ts`) e compartilhada com `Turbo-Static`, `Conversations`, `Marketing`, `Payments` e `Memberships`:
- Navegacao por pastas hierarquicas (`New Folder`, breadcrumbs, mover entre pastas), upload multiplo drag-and-drop com barra de progresso, pesquisa instantanea, filtros por tipo (`Images`, `Videos`, `Audio`, `Documents`, `All`), ordenacao (`Name`, `Date`, `Size`), visualizacao `Grid` <-> `List`, `Trash` (lixeira recuperavel), preview inline, botao `Get Link` (copia URL CDN publica), renomear, baixar, excluir e painel de uso de cota vinculado a `Agency Settings > Media Storage Usage`.

---

## 3. Modulo `Reputation` (`/v2/location/:locationId/reputation/*`)

### 3.1. Barra Horizontal de Sub-Navegacao (`Top Sub-Nav` — 8 Abas Exatas Auditadas)
1. `Overview` (`/reputation/overview`)
2. `Requests` (`/reputation/requests`)
3. `Reviews` (`/reputation/reviews`)
4. `Video Testimonials` [New] (`/reputation/video-testimonials`)
5. `Widgets` (`/reputation/widgets`)
6. `Listings` (`/reputation/listings`)
7. `GBP Optimization` (`/reputation/gbp-optimization`)
8. `Settings` (`/reputation/settings`)

### 3.2. Detalhamento Completo Auditado
1. **`Overview`:**
   - Sub-abas `My Stats` e `Competitor Analysis` + botao primario **`Send Review Request`**, filtros `Sources`, `Sections` e intervalo `DD/MM/YYYY - DD/MM/YYYY`.
   - Card `Connect accounts` + **Checklist de Onboarding de Reputacao (`0/6`)**:
     1. `Connect Google Business Profile` (`Go`)
     2. `Setup Review Link`
     3. `Configure Reviews AI`
     4. `Create a Review Widget`
     5. `Send your 1st Review Request`
     6. `Connect more platforms`
   - Cards e graficos: `Invites Goal`, `Reviews Received`, `Average Rating`, `Sentiment Analysis` (positivo/neutro/negativo via `llm-gateway.ts`), `Reviews and ratings trend` e `Review response`.
2. **`Requests`:**
   - Botoes `Configure Review Link` e `Send Review Request`; busca `Search by name, email, or phone`; filtros `Status` (`Sent`, `Opened`, `Clicked`, `Reviewed`, `Failed`) e `Sent via` (`SMS`, `Email`, `WhatsApp`); tabela completa com reenvio.
3. **`Reviews`:**
   - Botoes **`AI Summary`** (resumo executivo das avaliacoes gerado por IA), `Add Reviews`, `Send Review Request`; filtros `Ratings` (1-5 estrelas), `Sources` (Google, Facebook, Manual), `Start Date`, `End Date`; feed de avaliacoes com resposta direta, sugestao via `Reviews AI` ou abertura na thread de `Conversations`.
4. **`Video Testimonials` [New]:**
   - Criador de paginas/links de coleta de depoimentos em video gravados direto na webcam/celular do cliente (armazenados no R2 via `storage-service.ts`), fila de aprovacao e incorporacao em paginas do **Turbo-Static**.
5. **`Widgets`:**
   - Construtor visual de widgets de avaliacoes (`List`, `Masonry`, `Grid`, `Legacy Slider`, `Floating Badge`) com filtro de nota minima, cores, fontes, botao "Escreva uma avaliacao" e codigo `<script>` embeddavel em sites externos ou bloco nativo do **Turbo-Static**.
6. **`Listings` & `GBP Optimization`:**
   - Gestao de consistencia NAP (`Name, Address, Phone`) em diretorios locais e checklist de otimizacao do Google Business Profile (horario, fotos, categorias, posts, perguntas e respostas).
7. **`Settings` — Todas as 9 Sub-abas Internas Auditadas:**
   1. `Reviews AI`: Modos **`Auto Responses`** (*Automatically sends review responses*), **`Suggestive`** (*Helps you articulate review responses*) e **`Off`**; `Wait time before responding (Mins)`; `Respond to Reviews - Drip Mode`; tabela **`Reviews AI Agents`** (`Create Starter Agents`, `Create Agent`, colunas `Agent Name`, `Date Updated`, `Review Type`, `Review Source`, `Tones`, `Responses`).
   2. `Review Link`: Link direto customizavel para Google/Facebook ou pagina de balanceamento de revisoes.
   3. `SMS Requests`: Mensagem padrao, imagem opcional, horario/frequencia e lembretes de follow-up.
   4. `Email Requests`: Assunto, remetente, template visual e cadencia de reenvio.
   5. `WhatsApp Requests`: Template HSM aprovado e cadencia.
   6. `Reviews QR`: Geracao de QR Code fisico para balcao/mesa conectado ao motor de QR Codes do **Turbo-Static**.
   7. `Spam Reviews`: Deteccao e sinalizacao de avaliacoes suspeitas.
   8. `Reviews in Conversations`: Toggle para espelhar avaliacoes na caixa de entrada omnichannel.
   9. `Integrations`: Conexao OAuth Google Business Profile, Facebook Pages e outras fontes.

---

## 4. Modulo `Reporting` (`/v2/location/:locationId/reporting/*`)

### 4.1. Barra Horizontal de Sub-Navegacao (`Top Sub-Nav` — 7 Abas Exatas Auditadas)
1. `Custom reports` (`/reporting/reports`)
2. `Google Ads report` (`/reporting/google-ads`)
3. `Meta Ads (Facebook Ads) report` (`/reporting/facebook-ads`)
4. `Attribution report` (`/reporting/attribution`)
5. `Call report` (`/reporting/call`)
6. `Appointment report` (`/reporting/appointment`)
7. `Local Marketing Audit` (`/reporting/local-marketing-audit`)

### 4.2. Detalhamento Funcional das 7 Abas
1. **`Custom reports`:** Construtor drag-and-drop de relatorios multi-pagina (combinando widgets de CRM, Ads, Ligacoes, Agendamentos, Pagamentos e comentarios inteligentes gerados por IA), exportacao PDF e envio recorrente agendado por e-mail (diario/semanal/mensal) via `queue-cache.ts` + `mail-service.ts`.
2. **`Google Ads report`:** KPIs (`Impressions`, `Clicks`, `Conversions`, `Client Spend`, `Avg. CPC`, `Cost Per Conversion`, `CTR`, `ROI`), abas `Campaigns`, `Ad Groups`, `Ads`, `Keywords` filtrados por periodo.
3. **`Meta Ads (Facebook Ads) report`:** KPIs (`Impressions`, `Clicks`, `Conversions`, `Spend`, `CPC`, `CTR`, `CPL`, `ROAS`), abas `Campaigns`, `Ad Sets`, `Ads`, `Demographics`.
4. **`Attribution report` (Auditado Verbatim):**
   - Alternador **`First attribution`** vs **`Last attribution`**.
   - KPIs: `Revenue closed`, `Opportunities won`, `Total leads`, grafico temporal `Revenue | Leads` (`Revenue generated` por `Day / Week / Month`).
   - Tabela **`Session events`** (com `Columns`, `Export`, `Filters`) exibindo as **11 colunas exatas**: `Event type`, `Source`, `Contact`, `Campaign`, `UTM medium`, `UTM content`, `UTM source`, `UTM term`, `Referrer`, `URL link`, `Created at` — alimentada diretamente pelos eventos de pagina/formulario/checkout recebidos do **`Turbo-Static`**.
5. **`Call report`:** Chamadas `Incoming` vs `Outgoing`, `Answered`, `Missed`, `First-time Callers`, `Average Call Duration`, gravacoes/transcricoes e ranking por agente ou numero de rastreamento.
6. **`Appointment report`:** `Booked`, `Confirmed`, `Showed`, `No-show`, `Cancelled`, taxa de comparecimento e tabela detalhada por calendario e responsavel.
7. **`Local Marketing Audit`:** Relatorios de auditoria local salvos e compartilhados com clientes/prospects.

---

## 5. Modulo `App Marketplace` (`/v2/location/:locationId/integration`)

- **Cabecalho Auditado:** `Marketplace Apps — Get more out of your CRM. Explore apps & integrate them with your account seamlessly.` + seletor de escopo `Agency View / Sub-account View` + botao `Settings`.
- **7 Abas Superiores Exatas:** `All Apps`, `Installed Apps`, `App Reselling`, `AI Agents`, `Earnings`, `Support Tickets`, `Templates`.
- **7 Filtros Laterais em Accordion:** `Collections`, `Categories`, `App Contains`, `Business Niche`, `Built By`, `Pricing`, `Who can install the app?`.
- **Catalogo Paginado e Instalacao Segura:** Busca `Search Apps`, cards com icone, autor, instalacoes, nota media, badges `Free`/`Paid` e `WL` (White-Label); fluxo de instalacao OAuth 2.0 com PKCE (`generatePkcePair` do `crypto-shield.ts`), revisao de escopos e revogacao instantanea.

---

## 6. Modulo `Settings` da Sub-Conta (`/v2/location/:locationId/settings/*` — Todas as 22 Telas Auditadas)

Ao clicar em `Settings` no rodape esquerdo da sub-conta, a sidebar esquerda alterna para o menu dedicado de configuracoes com o botao **`<- Go Back`** no topo e exatamente **22 telas distribuidas em 3 grupos**:

### Grupo 1: `MY BUSINESS` (5 Telas)
1. **`Business Profile` (`/settings/company`):**
   - `General Information`: `Location ID` (copiavel), `Business Logo` (`350x180 px`, drag-and-drop), `Friendly Business Name`, `Legal Business Name`, `Business Email`, `Business Phone`, `Branded Domain`, `Business Website`, `Business Niche`, `Business Currency`, `API Key`.
   - `Business Physical Address`: `Street Address`, `City`, `Postal / Zip Code`, `State / Prov / Region`, `Country`, `Time Zone`, `Platform Language` (`pt-BR`, `es`, `en`), `Outbound communication language`.
   - `Authorized Representative`: `First Name`, `Last Name`, `Email`, `Job Position`, `Phone Number`.
   - `General`: Toggles `Allow Duplicate Contact`, `Allow Duplicate Opportunity`, `Merge Facebook Contacts by Name`, `Disable Contact Timezone`, `Mark Emails as Invalid due to Hard Bounce`, `Validate phone numbers when first SMS is sent to a new contact`, `Make SMS Compliant` (opt-out automatico `STOP`), `Make Email Compliant` (link unsubscribe automatico).
   - `Call & Voicemail Settings`: `Incoming Call Timeout` (segundos), upload de audio `Voicemail` MP3/WAV.
   - `Missed Call Text Back`: Toggle de ativacao + mensagem automatica editavel enviada quando uma chamada nao e atendida + botao `Send Test`.
   - `Enable / Disable Deprecated Features`.
2. **`My Profile` (`/settings/profile`):**
   - `Personal Data` (`Profile Image 512x512`, `First Name`, `Last Name`, `Email`, `Phone`, `Extension`, `Platform Language`), `Change Password` (`scrypt`), `Two-Factor Authentication (2FA/TOTP)` via `crypto-shield.ts`, `User Signature` (rich-text + toggle incluir em todas as mensagens), `User Availability` (fuso e horarios semanais), `Calendar Configuration` (Google/Outlook/iCloud) e `Video Conferencing` (Zoom/Google Meet).
3. **`Billing` (`/settings/company-billing/billing`):**
   - `Billing Dashboard`: alerta quando nenhum cartao foi adicionado (`Payment Method Not Added` + `Add Payment Method`), aviso exclusivo para administradores de agencia (*Only Visible to You — Do not add your own card to sub-accounts!*), resumo do plano da sub-conta, saldo da **`Wallet Credits`** com toggle **`Auto-Recharge`** (`When balance falls below $X, recharge $Y`), gerenciamento de cartoes, historico de faturas e extrato detalhado de creditos (SMS, chamadas, e-mail, IA, bonus de onboarding `$2` + `$15`).
4. **`Users` (`/settings/users` — `My Staff`):**
   - Lista de membros da sub-conta (`Name`, `Email`, `Phone`, `User Type`, `Actions`), botao `+ Add Employee`, criacao/edicao com abas `User Info`, **`User Permissions`** (switches granulares para cada um dos 18 modulos + permissoes de exportacao/exclusao/edicao + toggle `Only Assigned Data`), `User Roles` (`Account Admin` | `Account User`), `Call & Voicemail Settings`, `User Availability` e `Teams` (agrupamento de vendedores para Round Robin).
5. **`Opportunities & Pipelines` (`/crm-settings`):**
   - `Customize opportunity settings` (auditado verbatim):
     - Toggle `Allow different owners for primary contacts and opportunities`
     - Toggle `Automatically make opportunity owner a follower of the primary contact`
     - Toggle `Automatically make primary contact owner a follower of their opportunities`
     - Lista customizavel de motivos `Lost Reasons` obrigatorios ao marcar oportunidade como perdida + `Save changes`.

### Grupo 2: `BUSINESS SERVICES` (4 Telas)
6. **`Calendars` (`/settings/calendars`):**
   - Espelha integralmente a aba `Calendar settings` (`Meetings`, `Services [New]`, `Rentals [New]`, `Connections` + `Preferences`).
7. **`Email Services` (`/settings/smtp_service`):**
   - `SMTP Service` (LeadConnector Email / Mailgun / Amazon SES / Resend / SMTP Custom com senhas cifradas via `crypto-shield.ts`), `Dedicated Domain & IP` (registros SPF, DKIM, DMARC, MX e Tracking CNAME com verificacao DNS), `Reply & Forward Settings`, `Email Verification` e `Email Analytics / Risk Assessment`.
8. **`Phone System` (`/settings/phone_system`):**
   - **6 Sub-abas Exatas Auditadas:** `Phone numbers` (comprar/conectar numero, encaminhamento, gravacao, whisper, Number Pools), `Regulatory Bundles` (documentacao regulatoria/KYC por pais), `Messaging` (SMS/MMS, opt-out, A2P), `Voice` (Voicemail Drops, call timeout, gravacao), `Trust Center` (A2P 10DLC / SHAKEN-STIR / CNAM) e `Additional Settings`.
9. **`WhatsApp` (`/settings/whatsapp`):**
   - Tela de ativacao/assinatura `Subscribe to WhatsApp Messaging` (opcao de assinatura pela agencia sem revenda com cobranca na carteira ou revenda configurada em `Agency > Reselling`), conexao de numeros WhatsApp Business API oficial (Meta Cloud API) ou gateway homologado, gerenciamento de `Templates` HSM (criacao, variaveis, botoes rapidos e status de aprovacao), `Flows`, `Media` e metricas de qualidade/tier de envio.

### Grupo 3: `OTHER SETTINGS` (13 Telas)
10. **`Objects` (`/settings/objects`):**
    - Secao `Standard objects` (`Opportunities`, `Contacts`, `Companies` com customizacao de campos e layout de card) + botao **`Add custom object`** para criar **`Custom Objects`** (ex.: `Imoveis`, `Veiculos`, `Pacientes`, `Processos`) com nome singular/plural, icone, campos proprios e **`Associations`** (relacionamentos `1:N` e `N:N` com Contatos, Empresas e Oportunidades exibidos na Ficha 360).
11. **`Custom Fields` (`/settings/fields`):**
    - Abas e contadores auditados verbatim: **`All (38)`**, **`Contact (16)`**, **`Opportunity (10)`**, **`Company (12)`**; sub-abas **`Fields` | `Folders`**; botoes `Create folder` e `Create field`; filtros `Field type`, `Created`, `Source` e seletor `6/7 columns`.
    - Suporte a todos os tipos de campo: `Single Line`, `Multi Line`, `Text Box List`, `Number`, `Phone`, `Monetary`, `Dropdown (Single)`, `Dropdown (Multiple)`, `Radio Select`, `Checkbox`, `Date Picker`, `File Upload`, `Signature`.
12. **`Custom Values` (`/settings/custom_values`):**
    - Botoes `Add folder` e `Add custom value`; abas **`All values` | `Folders`**; busca `Search values`; tabela com colunas `Name`, `Folder`, `Key` (`{{custom_values.chave}}`) e `Value` (pre-populado no onboarding Ask AI com `Marketing - New Booking Thank You Page URL`, `Marketing - Website Booking Page URL` e `Promotion Name`), interpolados em e-mails, SMS, WhatsApp, workflows e **sincronizados automaticamente com o `Turbo-Static`** para uso em paginas e funis.
13. **`Import Data` (`/settings/import-data`):**
    - Assistente guiado multi-passo para importar `Contacts`, `Opportunities`, `Companies` ou `Custom Objects` via CSV ou conectores (`HubSpot`, `Mailchimp`, `ActiveCampaign`, `Pipedrive`, `RD Station`), mapeamento de colunas, deduplicacao, atribuicao de tags/workflows e historico de importacoes.
14. **`Manage Scoring` (`/settings/scoring`):**
    - Construtor de perfis de **`Lead Scoring`** (perfil inicial `Engagement Score`), botao `Add new rule`, tabela `Action | Calculation` (pre-populado com regras como `if an email is - Opened -> Add Points 1`, `if an appointment Status is - Confirmed -> Add Points 1`, `if a contact reply and contact Has tag -> Add Points 1`), suporte a pontuacao positiva/negativa por eventos (incluindo `Form/Survey/Quiz Submitted` no `Turbo-Static`), publicacao live e exibicao na Ficha 360 e Smart Lists.
15. **`Domains & URL Redirects` (`/settings/domain`):**
    - Abas **`Domains` | `URL Redirects`**: fluxos `Purchase domain`, `Transfer-In Domain` e `Connect a domain` (Free SSL, DDoS Protection & WHOIS privacy, DNS automatico e verificacao via **`Turbo-Static` (`customDomainService.ts` + Cloudflare OAuth 2.0)**) + tabela de redirecionamentos `301` / `302` (`SiteRedirectRule`) sincronizados diretamente na borda.
16. **`External Tracking` (`/settings/external-tracking`):**
    - **3 Abas Exatas Auditadas:** `Installation`, `Troubleshoot` e `Settings`.
    - Seletor `HTML forms` | `iframe forms`, snippet copiavel `<script src=".../js/external-tracking.js" data-tracking-id="tk_..."></script>` para colar antes de `</body>` em sites externos, capturando visitantes, envios de formularios e UTMs para `Reporting > Attribution`, mais cards `Quick actions`: **`Analytics`** (`View analytics`) e **`Form submissions`** (`Submissions`).
17. **`Integrations` (`/settings/lc-integrations`):**
    - Catalogo pesquisavel `All Integrations` com botoes `Connect` / `Manage` (todos os tokens cifrados com `encryptSecretAtRest`): `Google Calendar`, `Google` (Drive, Sheets, Gmail, Analytics, AdWords), `OpenAI Ads`, `LinkedIn`, `TikTok Messaging`, `Instagram`, `Facebook`, `Payments and Checkout` (Stripe, PayPal, Square), `Google Lead Ads`, `Xero`, `QuickBooks`, `Wave`, `Slack`, `Clio`, `Canva`, `Printful`, `Printify`, `Google Merchant Center`, `Shippo`, `Shipstation`, `Shopify`, `WooCommerce` e **Integracao Nativa `Turbo-Static`**.
18. **`Private Integrations` (`/settings/private-integrations`):**
    - Criacao de tokens privados escopados (`kb_live_*` via `crypto-shield.ts`) com nome, descricao, selecao granular de permissoes (`contacts.readonly`, `contacts.write`, `opportunities.write`, `conversations.write`, `calendars.write`, `payments.readonly`, `workflows.readonly`, `sites.manage`), rotacao com periodo de carencia e auditoria de chamadas.
19. **`Tags` (`/settings/tags`):**
    - Abas **`Tags` | `Categories`**, botoes `Create category` e `Create tag`, busca e tabela com colunas exatas **`Tag name`**, **`Description`**, **`Category`**, **`Created`**, **`Updated`**, **`Actions`** (pre-populado no onboarding Ask AI com `follow-up`, `warm lead`, `high priority`) + mesclagem e exclusao segura.
20. **`Labs` [New] (`/settings/labs`):**
    - Portal `Welcome to our Beta Program` com busca e cards de feature flags Beta exibindo descricao expandivel (`Show More`), contador **`Activate now - Live in X days`**, links `Changelog` / `Support Docs`, botao `Submit Feedback` e toggle individual por sub-conta (respeitando overrides da `Agency Settings > Labs`).
21. **`Audit Logs` (`/settings/audit/logs`):**
    - Abas **`Audit Logs` | `Exports`**, botoes `Export` e `Refresh`, filtros **`Search by Document ID`**, **`Select users`**, **`Module - All`**, **`Action - All`**, tabela com colunas exatas **`Name`**, **`Module`**, **`Action`**, **`Done By`**, **`Date & Time`** consultando a tabela imutavel `audit_logs` do Kore-Base filtrada por `location_id` + modal de diff JSON.
22. **`Brand Boards` (`/marketing/brand-boards`):**
    - Atalho direto para `Marketing > Brand Boards` (`Design Kit` + `Brand Voice` sincronizados com `Turbo-Static` e `Payments`).
