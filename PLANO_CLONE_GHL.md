# Plano Mestre de Clonagem 100% — CRM Alto Nível (Base Kore-Base / Padrão GoHighLevel v2)

## 1. Diretrizes Inegociáveis do Projeto
- **Repositório Oficial:** `Diegaosx/crm-alto-nivel` (`origin/main`), inicializado a partir do `Diegaosx/Kore-Base`.
- **Fidelidade Total (100% Pixel & Comportamento):** Nenhum menu, submenu, botão, modal, tooltip, ação inicial, onboarding, carteira de créditos, atalho (`Ctrl+K`), quick action ou configuração do GoHighLevel v2 pode ser omitido. O usuário final que já conhece o GoHighLevel deve se sentir exatamente na mesma plataforma.
- **Base de Segurança Kore-Base Preservada:**
  - `apps/api/src/security/crypto-shield.ts` (criptografia, hashing, sanitização, proteção de tokens/chaves).
  - Autenticação robusta, 2FA/MFA, OAuth (`google`, `github`), sessões seguras, RBAC multi-nível e `audit_logs`.
  - Monorepo TypeScript (`apps/admin`, `apps/api`, `apps/web`, `packages/shared`) + PostgreSQL (`pg-driver.ts`).
- **Idiomas (i18n):** Foco exclusivo nos **3 idiomas já existentes no Kore-Base**:
  - `pt-BR` (Português do Brasil)
  - `es` (Español)
  - `en` (English)
- **Conta GoHighLevel Auditada ao Vivo:** Location ID `diAa14bSgnmqrh5gxEml` (`Diegao — Salvador, BA`).

---

## 2. Anatomia Exata do Shell Global (Header, Sidebar, Popovers e Footer)

### 2.1. Sidebar Esquerda Escura (`#1e2430` / Colapsável `224px` <-> `56px`)
1. **Topo — Logo da Plataforma / Agência:** Centralizado no topo da sidebar.
2. **Seletor de Sub-conta (`Location Switcher`):**
   - Card escuro arredondado exibindo ícone de localização/usuário, **Nome da Sub-conta** (`Diegao`) e **Cidade/UF** (`Salvador, BA`) com setas duplas cima/baixo.
   - **Ao clicar (Popover Branco Flutuante):**
     - Campo `Search for a sub-account` (lupa).
     - Link destacado em azul com ícone de retorno: **`Switch to Agency View`**.
     - Seção `ALL ACCOUNTS` listando cada sub-conta com avatar de inicial, nome, endereço completo (`Residencial Parque do Imbui, Salvador, BA`), ícone de **Home** (definir conta padrão) e ícone de **Pin** (fixar no topo).
3. **Barra de Busca Global + Botão Verde de Quick Actions (mesma linha):**
   - Campo `Search` com lupa à esquerda e badge de atalho `ctrlK` à direita (abre Command Palette global para navegar em páginas, contatos, oportunidades, ações e configurações).
   - **Botão Quadrado Verde com Ícone de Raio (`Quick Actions`)** à direita da busca. Ao clicar, abre o popover **`Quick Actions`** com 6 cartões clicáveis:
     1. `Add a Contact` — *Add a new Contact from scratch*
     2. `Book an Appointment` — *Book a new appointment in calendar*
     3. `Book a Service Appointment` — *Add a new appointment in Service*
     4. `Book a Rental Appointment` — *Add a new appointment in Rentals*
     5. `Send a Review Request` — *Send a review request to the customer*
     6. `Create an Opportunity` — *Create new qualified opportunity*
4. **Lista Principal de Módulos (Ordem, Nomes, Badges e Rotas Exatas Auditadas):**
   - **Bloco Superior (Operação Diária & Receita):**
     1. `Ask AI` (`/v2/location/:locationId/ask-ai`) — ícone estrelas + indicador de ponto azul quando há sugestão/onboarding ativo.
     2. `Dashboard` (`/v2/location/:locationId/dashboard`)
     3. `Conversations` (`/v2/location/:locationId/conversations/conversations`)
     4. `Calendars` (`/v2/location/:locationId/calendars/view`)
     5. `Contacts` (`/v2/location/:locationId/contacts/smart_list/All`)
     6. `Opportunities` (`/v2/location/:locationId/opportunities/list`)
     7. `Payments` (`/v2/location/:locationId/payments/invoices`)
   - **Divisor Horizontal Sutil (`1px`)**
   - **Bloco Inferior (IA, Marketing, Automação, Entrega & Gestão):**
     8. `AI Studio` + badge amarelo **`Beta`** (`/v2/location/:locationId/vibe`)
     9. `AI Agents` (`/v2/location/:locationId/ai-agents/agent-studio`)
     10. `Marketing` (`/v2/location/:locationId/marketing/social-planner`)
     11. `Automation` (`/v2/location/:locationId/automation/workflows`)
     12. `Sites` (`/v2/location/:locationId/funnels-websites/funnels`)
     13. `Memberships` (`/v2/location/:locationId/memberships/client-portal/client-portal-ai`)
     14. `Media Storage` (`/v2/location/:locationId/media-storage`)
     15. `Reputation` (`/v2/location/:locationId/reputation/overview`)
     16. `Reporting` (`/v2/location/:locationId/reporting/reports`)
     17. `App Marketplace` (`/v2/location/:locationId/integration`)
5. **Rodapé Fixo da Sidebar (`Footer`):**
   - `Settings` (`/v2/location/:locationId/settings/company`) — ícone de engrenagem ancorado na base esquerda.
   - Botão circular verde flutuante na borda inferior direita da sidebar (`<` / `>`) para colapsar/expandir a barra lateral (com persistência em `localStorage`).

### 2.2. Header Superior Global (`50px`, fundo branco, borda inferior `#e5e7eb`)
- **Esquerda do Header:** Título do módulo ativo em negrito + **Barra Horizontal de Sub-navegação (`Top Sub-Nav`)** com abas do módulo atual e sublinhado azul na aba ativa.
- **Direita do Header (Ordem Exata dos Controles Globais):**
  1. **Pílula da Carteira (`Wallet Credits`):** ex.: `✦ $2.00` -> `✦ $17.00` (fundo lilás claro `#f5f3ff`, texto roxo `#6d28d9`), abre resumo/extrato de créditos e recarga.
  2. **Botão Circular Verde — `Voice Calling` (Web Dialer):** discador telefônico flutuante (teclado numérico, seleção de número de origem, histórico de chamadas, status online).
  3. **Botão Circular Roxo Escuro — `Ask AI Assistant`:** abre drawer lateral do copiloto IA em qualquer tela (com bolinha vermelha de notificação quando há pendência).
  4. **Botão Circular Verde Escuro — `View Changelog` (Megafone):** abre drawer `What's New / Changelog` com novidades da plataforma e badge de não lidos.
  5. **Botão Circular Laranja — `Notifications` (Sino):** central de notificações em tempo real (conversas, tarefas, menções, agendamentos, pagamentos).
  6. **Botão Circular Azul — `Support` (`?`):** central de ajuda, documentação, vídeos tutoriais, chat/ticket de suporte.
  7. **Avatar Circular de Iniciais — `Profile Menu` (ex.: `DA`):** ao clicar abre dropdown contendo:
     - Avatar + Nome completo + E-mail + **Botão de QR Code** (login rápido no aplicativo mobile).
     - Seletor de idioma rápido (`pt-BR`, `es`, `en` — integração nativa Kore-Base).
     - `Login As` (`>`) — impersonação segura para administradores de agência logarem como outro membro da equipe com trilha de auditoria.
     - `Signout` — encerramento seguro da sessão.

---

## 3. Jornada Completa de Onboarding Inicial & Gamificação de Créditos (Auditado 100%)

Todo cliente novo que cria uma conta/sub-conta passa exatamente por esta experiência:

### 3.1. Questionário Conversacional (`Ask AI Onboarding`)
- Saudação personalizada analisando o domínio do cliente: *"Hey <Nome>, welcome! I'm your onboarding assistant. I've already looked at <dominio>. A few quick questions and I'll set up your account around the way you do business."*
- **4 Perguntas com cards de resposta rápida + botão `Change` após responder:**
  1. *How do you plan to use the platform?* (`Run my business`, `Agency / Marketing services`, `SaaS business`, etc.)
  2. *Which industry are you focused on?* (`Real estate`, `Health & Wellness`, `Home Services`, `E-commerce`, `Coaching & Consulting`, `Legal`, `Financial`, `Other`, etc.)
  3. *How many clients do you currently manage, or expect to manage?* (`Just starting`, `1–10`, `11–50`, `50+`)
  4. *Which tools do you use today?* ( Botões com ícones: `Calendly`, `WordPress`, `ClickFunnels`, `Mailchimp`, `ActiveCampaign`, `Wix`, `HubSpot`, `Squarespace` + combobox `Search tools` + botão `Skip`).

### 3.2. Tela Animada de Provisionamento (`Setting up your account`)
- Card central com ícone roxo, contador ao vivo **`63 assets added`** e barra de progresso linear roxa na base:
  - `READING YOUR ANSWERS`: *Tailoring the platform for <Industry>* (check verde).
  - `INSTALLING YOUR <INDUSTRY> TOOLKIT`: checklist animado instalando snapshot do nicho.
  - `FUNDING YOUR WALLET`: *$2 starter credit added to your wallet*.
- **Banner Resumo + Modal `See what we added` (`ADDED TO YOUR ACCOUNT — 63 done-for-you assets are ready!`):**
  - Cabeçalho roxo `#6d28d9` + lista em accordion expansível com os **17 grupos de ativos pré-instalados**:
    1. `Email templates` (3)
    2. `Text & email templates` (2)
    3. `Workflow automations` (7)
    4. `Funnels & websites` (3)
    5. `Forms` (1)
    6. `Conversation AI` (1)
    7. `Pipelines` (2)
    8. `Calendar groups` (1)
    9. `Calendars` (2)
    10. `Voice AI agents` (1)
    11. `Custom fields` (30)
    12. `Custom values` (3)
    13. `Tags` (3)
    14. `Review settings` (1)
    15. `Contact Detail Views` (1)
    16. `Dashboards` (1)
    17. `Knowledge Bases` (1)
  - Rodapé do modal: `2 starter credit applied` + botão roxo `Let's build`.

### 3.3. Os 3 Quick Wins Guiados + Painel Direito de Recompensas (`Wallet Credits`)
- **Coluna lateral direita do Ask AI:**
  - Card `Onboarding call` (+badge `$25`) com botão roxo `Join onboarding call`.
  - Card `Wallet credits` mostrando saldo grande (`$2` -> `$17`) e barra de progresso.
  - Checklist `WALLET CREDITS (1/4 -> 2/4)`:
    - `Welcome credit` (`$2` concluído)
    - `Complete any action` (`+$15` desbloqueado imediatamente ao concluir qualquer um dos 3 Quick Wins!)
    - `Join onboarding call` (`+$25`)
    - `Skip the free trial` (`+$50`)
- **Fluxo dos 3 Quick Wins no chat:**
  - **Win 1 of 3 — Your first contact:** Card `Get your contacts in` com link `Watch how it works (2 min)`, opção de importar da ferramenta escolhida na pergunta 4 (ex.: `Import from HubSpot` — *5 min · Tags, owners and custom fields kept*), opção `Add a contact manually` (*Enter a name and email or phone, and I'll create it for you*), badge `+$15 wallet credits` e `Skip for now`.
  - **Win 2 of 3 — Calendar:** Card inline `What would you like to name your calendar?` (valor sugerido `Discovery Call` + botão `Submit`). Ao enviar: cria o calendário pessoal de 30 min automaticamente, exibe card verde `STEP 2 OF 3 · COMPLETE`, banner dourado `You unlocked $15 in credits!` (atualizando o header na hora para `$17.00`) e card com URL pública de agendamento + botão `View calendar link`.
  - **Win 3 of 3 — Pipeline:** Card inline `What would you like to name your pipeline?` (valor sugerido `Sales` + botão `Submit`).
  - **Card Resumo Final (`1/2/3 OF 3 DONE`):** Status consolidado de `Contact`, `Pipeline` e `Calendar` com links de ação rápida + card `RECOMMENDED NEXT: Join onboarding call (+$25 wallet credits)`.
- **Sub-sidebar Esquerda do módulo `Ask AI`:** Botão `Open sidebar` (histórico de conversas IA), `New chat` e avatar inferior do usuário (`DS`).

---

## 4. Inventário Auditado de Todos os 18 Módulos da Sub-conta e Todas as Suas Sub-Abas

### Módulo 1: `Ask AI` (`/ask-ai`)
- Histórico de chats IA, assistente operacional conectado às ferramentas do CRM (criar contato, criar calendário, criar pipeline, tirar dúvidas, redigir copy, analisar métricas) + modo Onboarding para contas novas.

### Módulo 2: `Dashboard` (`/dashboard`)
- **Barra de controles superior:** Seletor de múltiplos dashboards (`Dashboard v`), botão `+ New` (criar novo dashboard com permissões), botão `Refresh`, botão `Add sticky note`, seletor de período (`Last 30 days`), botão `Dashboard summary` (resumo executivo gerado por IA), botão `Edit dashboard` (galeria de widgets drag-and-drop com salvamento automático + tour tooltip `NEW: Your dashboard editor just leveled up`), botão `Send as report` e menu `More actions` (`...` — duplicar, gerenciar permissões, definir padrão, excluir) + `Quick filters`.
- **Widgets padrão instalados e auditados:**
  1. `Opportunity status` (donut chart por pipeline: Open, Abandoned, Won)
  2. `Opportunity value` (barras horizontais por status + `Total revenue`)
  3. `Conversion rate` (gauge/percentual + `Won revenue`)
  4. `Funnel` (funil em barras por etapa do `Marketing Pipeline` com colunas `Cumulative` e `Next step conversion`)
  5. `Stages distribution` (donut chart por etapa)
  6. `Manual actions` (Phone, SMS, Total Pending)
  7. `Tasks` (lista de tarefas pendentes/atrasadas com filtro por usuário)
  8. `Lead source report` (tabela paginada: Source, Total Leads, Total Values, Open, Won, Lost, Abandoned, Win %)
  9. `Google Analytics count` & `Google Analytics chart` (estado conectado ou alerta `Connection expired. Reconnect to continue.`)
  10. `Google Business Profile` (Total views, Search desktop & mobile, Maps desktop & mobile, Conversations, Bookings, Website visits)
  11. Widget flutuante retrátil no canto inferior direito para contas novas: `Welcome <Name>! Join a Live Onboarding Call Now & Get $25 instantly!`.

### Módulo 3: `Conversations` (`/conversations/conversations`)
- **Sub-abas Superiores Exatas:**
  1. `Conversations` (`/conversations/conversations`)
  2. `Manual Actions` (`/conversations/manual_actions`)
  3. `Snippets` (`/conversations/templates`)
  4. `Trigger Links` (`/conversations/trigger-links`)
  5. `Analytics` (`/conversations/analytics`)
  6. Ícone `Settings`
- **Layout 3 Colunas na aba `Conversations`:**
  - Coluna 1: Seletor de caixa (`Team inbox` / `My inbox`), abas `Unread`, `All`, `Recent`, `Starred`, busca, ícone de filtro avançado, botão de nova mensagem, `Select all` para ações em massa, e empty state `All Caught Up!`.
  - Coluna 2: Histórico omnichannel unificado + composer multi-canal (SMS, Email, WhatsApp, Live Chat, Instagram DM, Facebook Messenger, Internal Comment, agendamento de envio, anexos, snippets, pagamento rápido, IA).
  - Coluna 3: Painel lateral retrátil do contato (dados cadastrais, tags, DND, oportunidades, agendamentos, tarefas, notas).

### Módulo 4: `Calendars` (`/calendars/view`)
- **Sub-abas Superiores Exatas:**
  1. `Calendar view` (`/calendars/view`) — grade Diária, Semanal, Mensal, botão `Today`, navegação de datas, filtro lateral de usuários/calendários/grupos, botão `+ New` agendamento/bloqueio de horário.
  2. `Appointment list view` (`/calendars/appointments`) — tabela filtrável por status (`Upcoming`, `Cancelled`, `All`), data, calendário e responsável.
  3. `Calendar settings` (`/settings/calendars`) — criação/edição de calendários (Personal Booking, Round Robin, Class Booking, Collective Booking, Service Menu), grupos, disponibilidade, formulários, pagamentos e conexões Google/Outlook/iCloud.

### Módulo 5: `Contacts` (`/contacts/smart_list/All`)
- **Sub-abas Superiores Exatas:**
  1. `Smart Lists` (`/contacts/smart_list/All`) — barra de ações em massa (`+` Novo contato, Pipeline change, Add to Automation, Send SMS, Send Email, Add Tag, Remove Tag, Delete, Export, Import, Merge), busca rápida, `Columns` customizáveis e painel lateral `More Filters` salvável como Smart List dinâmica.
  2. `Bulk Actions` (`/contacts/bulk/actions`) — histórico, progresso, estatísticas e reversão/cancelamento de operações em lote.
  3. `Custom Fields` (`/settings/fields`) — atalho direto para gestão de campos personalizados.
  4. `Tasks` (`/tasks`) — gerenciador global de tarefas vinculadas a contatos.
  5. `Companies` (`/businesses/list`) — cadastro e visão B2B de empresas vinculadas a múltiplos contatos.
  - *(Mais tela de `Restore` contatos excluídos e Ficha 360º individual do contato: 3 colunas com campos/pastas à esquerda, timeline/conversa ao centro e atividades/tarefas/notas/compromissos/oportunidades/documentos/pagamentos à direita).*

### Módulo 6: `Opportunities` (`/opportunities/list`)
- **Sub-abas Superiores Exatas:**
  1. `Opportunities` (`/opportunities/list`) — Seletor de Pipeline (`Marketing Pipeline`), contador de oportunidades, botões `Import`, `+ Add opportunity`, alternador Kanban Board <-> `List`, `Advanced filters`, `Sort`, `Manage fields` (configuração visual dos cards Kanban).
  2. `Forecast` (`/opportunities/forecast`) — previsão de receita ponderada por período, estágio e vendedor.
  3. `Pipelines` (`/opportunities/pipeline`) — CRUD de pipelines, etapas, probabilidades de fechamento e visibilidade em relatórios/funil.
  4. `Bulk Actions` (`/opportunities/bulk-actions`) — histórico de importações e edições em lote de oportunidades.

### Módulo 7: `Payments` (`/payments/invoices`)
- **Sub-abas Superiores Exatas (11 abas auditadas):**
  1. `Invoices & Estimates` (`/payments/invoices`) — KPIs no topo (`Draft`, `Due`, `Received`, `Overdue`), filtros de data/status, geração de faturas avulsas e recorrentes, orçamentos convertíveis em fatura.
  2. `Documents & Contracts` (`/payments/proposals-estimates`) — propostas comerciais e contratos com assinatura eletrônica e templates.
  3. `Orders` (`/payments/v2/orders`) — pedidos de funis, lojas, formulários e faturas.
  4. `Subscriptions` (`/payments/v2/subscriptions`) — assinaturas recorrentes ativas, canceladas e inadimplentes.
  5. `Payment Links` (`/payments/v2/paymentlinks`) — links diretos de checkout compartilháveis.
  6. `Transactions` (`/payments/v2/transactions`) — extrato completo de cobranças e estornos.
  7. `Products` (`/payments/products`) — catálogo de produtos, preços (único/recorrente), variantes e coleções.
  8. `Coupons` (`/payments/coupons`) — cupons de desconto percentual ou fixo.
  9. `Gift Cards` (`/payments/gift-cards`) — emissão, saldo e resgate de cartões-presente.
  10. `Settings` (`/payments/settings/receipts`) — recibos, impostos/taxas, notificações, frete e numeração.
  11. `Integrations` (`/payments/integrations`) — Stripe, PayPal, Authorize.net, NMI, Square, Mercado Pago / Asaas (extensível) e métodos manuais.

### Módulo 8: `AI Studio` [Beta] (`/vibe`)
- Ambiente `let's vibe` — builder generativo conversacional (prompt-to-app / prompt-to-funnel / automação assistida por IA com preview visual lado a lado).

### Módulo 9: `AI Agents` (`/ai-agents/agent-studio`)
- **Sub-abas Superiores Exatas (8 abas auditadas):**
  1. `Managed Agents` (`/ai-agents/agent-studio`) — pastas, `New agent`, `Import from`, construtor livre (`Build your own agent`) e galeria `Start from a use case` (*Social Media Posting*, *Lead Research & Scoring*, *Review Request*, *New Deal Brief*, *Email Campaign*, *Weekly Creative Studio*, *Prospect Finder*, *Competitor Watch*, *Marketing Performance Report*).
  2. `Voice AI` (`/ai-agents/voice-ai`) — agentes telefônicos de voz (inbound/outbound, voz, prompt, transferência, agendamento).
  3. `Conversation AI` (`/ai-agents/conversation-ai`) — bot omnichannel (Off, Suggestive, Auto-Pilot) para SMS, WhatsApp, Web Chat, IG e FB.
  4. `Knowledge Base` (`/ai-agents/knowledge-base`) — treinamento por URLs/web crawler, FAQs e documentos PDF/texto.
  5. `Agent Templates` (`/ai-agents/agent-templates`) — marketplace de templates de agentes.
  6. `Content AI` (`/ai-agents/content-ai`) — histórico e geração de textos e imagens com IA.
  7. `Agent Logs` (`/ai-agents/agent-logs`) — auditoria detalhada de execuções, decisões e chamadas de ferramentas dos agentes.
  8. `AI Usage` (`/ai-agents/ai-usage`) — consumo de tokens, minutos de voz e custos na carteira.

### Módulo 10: `Marketing` (`/marketing/social-planner`)
- **Sub-abas Superiores Exatas (9 abas auditadas):**
  1. `Social Planner` — calendário editorial, agendamento multi-rede (Instagram, Facebook, LinkedIn, X, Google Business, TikTok, YouTube), CSV em massa, RSS e fila recorrente.
  2. `Emails` — `Campaigns` e `Templates` com editor drag-and-drop/HTML, métricas de abertura/clique e agendamento/lote.
  3. `Snippets` — blocos rápidos reutilizáveis de texto e e-mail.
  4. `Countdown Timers` — cronômetros dinâmicos para e-mails e páginas de vendas.
  5. `Trigger Links` — links rastreáveis que disparam automações ao clique + analytics de cliques.
  6. `Affiliate Manager` (`v` dropdown) — campanhas de afiliados, afiliados, comissões, payouts e mídia promocional.
  7. `Brand Boards` — kits de identidade visual (logos, paletas HEX, tipografia e tom de voz da marca).
  8. `Ad Manager` — criação e gestão de campanhas Meta Ads e Google Ads integrada.
  9. `Prospecting` — prospecção de empresas locais com relatório automático de auditoria de marketing.

### Módulo 11: `Automation` (`/automation/workflows`)
- **Sub-abas Superiores Exatas:**
  1. `Workflows` (`/automation/workflows`) — pastas, busca, filtros (`Draft`, `Published`), criação do zero ou receitas prontas, e **Workflow Visual Canvas Builder** (múltiplos Triggers, Actions de CRM/Mensagens/Pagamentos/Webhooks/IA, If/Else Branches, Wait, Goal Events, Settings, Enrollment History e Execution Logs).
  2. `Overview` (`/automation/overview`) — painel geral de saúde, erros e volume de execuções dos workflows.
  3. `Global Workflow Settings` (`/automation/workflows/settings`) — notificações de erro e regras globais de concorrência.

### Módulo 12: `Sites` (`/funnels-websites/funnels`)
- **Sub-abas Superiores Exatas (13 abas + ícone de engrenagem auditadas):**
  1. `Funnels` (`Build with AI`, `+ New funnel`, pastas, etapas do funil, split test A/B, publishing, stats, sales, settings)
  2. `Websites`
  3. `Stores` (e-commerce completo integrado a `Payments > Products`)
  4. `Webinars` (funis de webinar ao vivo e gravado)
  5. `Analytics` (tráfego, visualizações, opt-ins e vendas de páginas/funis)
  6. `Blogs` (posts, categorias, autores, SEO)
  7. `WordPress` (gestão/integração de sites WP)
  8. `Client Portal` (`v` dropdown: Dashboard, Branded Mobile App, Domain Setup, Settings)
  9. `Forms` (`Builder`, `Analyze`, `Submissions`)
  10. `Surveys` (`Builder`, `Analyze`, `Submissions` com lógica condicional por slides)
  11. `Quizzes` (`Builder`, `Analyze`, `Submissions` com pontuação e perfis de resultado)
  12. `Chat Widget` (construtor visual do balão de chat web: Live Chat, SMS/Email Chat, WhatsApp Chat, Voice AI)
  13. `QR Codes` (gerador de QR codes dinâmicos rastreáveis)
  14. Ícone `Settings` (URL Redirects, funil/site settings globais).

### Módulo 13: `Memberships` (`/memberships/client-portal/client-portal-ai`)
- **Sub-abas Superiores Exatas:**
  1. `Client Portal`
  2. `Courses` (`Dashboard`, `Products`, `Offers`, `Analytics`, `Settings`)
  3. `Communities` (`Groups`, canais, feed, gamificação/leaderboard, eventos)
  4. `Credentials` (Certificados e Badges digitais emitidos automaticamente na conclusão de cursos)
  5. `Gokollab Marketplace` [New] (diretório público/descoberta de comunidades e cursos).

### Módulo 14: `Media Storage` (`/media-storage`)
- Gerenciador completo de arquivos integrado ao `storage-service.ts` (Cloudflare R2 / S3): pastas, upload múltiplo drag-and-drop, lixeira, ordenação, visualização em grade/lista, preview de imagem/vídeo/áudio/documento, cópia rápida de URL pública e redimensionamento/recorte básico.

### Módulo 15: `Reputation` (`/reputation/overview`)
- **Sub-abas Superiores Exatas (7 abas auditadas):**
  1. `Overview` (`My Stats` — convites, nota média, sentimento, fontes; `Competitor Analysis`; botão `Send Review Request`)
  2. `Requests` (histórico de solicitações enviadas por SMS/E-mail/WhatsApp e status)
  3. `Reviews` (feed unificado Google/Facebook com resposta manual ou via Reviews AI)
  4. `Video Testimonials` [New] (coleta e aprovação de depoimentos em vídeo de clientes)
  5. `Widgets` (construtor de carrossel/grade de avaliações para embutir em sites)
  6. `GBP Optimization` (otimização do Perfil da Empresa no Google)
  7. `Settings` (Reviews AI, link direto de review, templates de SMS/Email/WhatsApp, regras de spam/frequência).

### Módulo 16: `Reporting` (`/reporting/reports`)
- **Sub-abas Superiores Exatas (7 abas auditadas):**
  1. `Custom reports` (`/reporting/reports`) — construtor e agendador de relatórios multi-página.
  2. `Google Ads report` (`/reporting/google-ads`)
  3. `Meta Ads (Facebook Ads) report` (`/reporting/facebook-ads`)
  4. `Attribution report` (`/reporting/attribution`) — First Attribution vs Last Attribution por campanha/UTM.
  5. `Call report` (`/reporting/call`) — chamadas recebidas, realizadas, perdidas, duração e gravações.
  6. `Appointment report` (`/reporting/appointment`) — agendados, confirmados, comparecidos (`Showed`), `No-show`, cancelados.
  7. `Local Marketing Audit` (`/reporting/local-marketing-audit`).

### Módulo 17: `App Marketplace` (`/integration`)
- **Cabeçalho:** Título `Marketplace Apps`, filtro `Agency View / Sub-account View`, botão `Settings`.
- **Sub-abas Exatas:** `All Apps`, `Installed Apps`, `App Reselling`, `AI Agents`, `Earnings`, `Support Tickets`, `Templates`.
- **Filtros Laterais Esquerdes (Accordions):** `Collections`, `Categories`, `App Contains`, `Business Niche`, `Built By`, `Pricing`, `Who can install the app?`.
- **Grade de Cards Paginada:** Busca `Search Apps`, contador de apps, cards com ícone, nome, autor, contador de instalações, descrição, avaliação em estrelas, tags (`Free`/`Paid`, `✓ WL` White-Label) e tela de instalação OAuth/Webhook/Permissões.

### Módulo 18: `Settings` (`/settings/company` — Sidebar Própria com Botão `<- Go Back`)
Ao entrar em `Settings`, a sidebar esquerda muda para o menu dedicado de configurações com botão **`<- Go Back`** no topo e **22 itens divididos em 3 seções exatas**:

- **Seção 1: `MY BUSINESS`**
  1. `Business Profile` (`/settings/company`) — `General Information` (Location ID copiável, Full logo upload 350x180, Friendly Business Name, Legal Business Name, Business Email, Business Phone, Branded Domain, Business Website, Business Niche, Business Currency, API Key), `Business Physical Address` (Street, City, Postal/Zip, State, Country, Time Zone, Platform Language, Outbound communication language), `Authorized Representative`, `General` (Allow duplicate contact/opportunity, Merge Facebook contacts, Disable contact timezone, Mark emails as invalid due to hard bounce, Validate phone numbers), `Call & Voicemail Settings`, `Missed Call Text Back` e `Enable/Disable Deprecated Features`.
  2. `My Profile` (`/settings/profile`) — Dados pessoais, foto, senha, 2FA (Kore-Base MFA), assinatura de e-mail, disponibilidade de trabalho, videoconferência (Zoom/Meet) e sincronização de calendário pessoal.
  3. `Billing` (`/settings/company-billing/billing`) — Assinatura atual, carteira de créditos (`Wallet` + auto-recharge), métodos de pagamento, faturas e histórico detalhado de consumo.
  4. `Users` (`/settings/users` / `My Staff`) — Gestão da equipe, papéis, permissões granulares por módulo (toggle individual para cada menu), `Only Assigned Data`, configuração de ramal/voicemail, horários e equipes.
  5. `Opportunities & Pipelines` (`/crm-settings`) — Configurações globais de oportunidades e automação de movimentação entre estágios.

- **Seção 2: `BUSINESS SERVICES`**
  6. `Calendars` (`/settings/calendars`) — Calendários, grupos, conexões, preferências e customizações.
  7. `Email Services` (`/settings/smtp_service`) — Provedores SMTP / LeadConnector Email / Resend / SES, domínios dedicados (DKIM/SPF/DMARC), IPs dedicados, Reply & Forward settings, Email Verification e Risk Assessment.
  8. `Phone System` (`/settings/phone_system`) — Números telefônicos, Trust Center (A2P 10DLC / KYC), Voice settings, Messaging settings, Number Pools e Voicemail Drop.
  9. `WhatsApp` (`/settings/whatsapp`) — Conexão oficial WhatsApp Business API / QR Gateway, números, templates HSM aprovados, fluxos e estatísticas de qualidade.

- **Seção 3: `OTHER SETTINGS`**
  10. `Objects` (`/settings/objects`) — Objetos padrão (`Contacts`, `Companies`, `Opportunities`) e **Custom Objects** (criação de entidades personalizadas e relacionamentos N:N).
  11. `Custom Fields` (`/settings/fields`) — Criação de campos (texto, número, moeda, data, select, multi-select, checkbox, arquivo, assinatura), pastas e condições.
  12. `Custom Values` (`/settings/custom_values`) — Variáveis globais reutilizáveis (`{{ custom_values.chave }}`) organizadas em pastas.
  13. `Import Data` (`/settings/import-data`) — Assistente de importação universal (Contatos, Oportunidades, Empresas) via CSV ou conectores de terceiros.
  14. `Manage Scoring` (`/settings/scoring`) — Regras de pontuação automática de leads (`Lead Scoring` positivo e negativo por eventos).
  15. `Domains & URL Redirects` (`/settings/domain`) — Conexão de domínios/subdomínios com verificação DNS/SSL e tabela de redirecionamentos 301/302 (`URL Redirects`).
  16. `External Tracking` (`/settings/external-tracking`) — Script universal de rastreamento para capturar formulários e pageviews em sites externos.
  17. `Integrations` (`/settings/lc-integrations`) — Cards de conexão OAuth direta (Google Account, Facebook & Instagram, Stripe, Shopify, TikTok, LinkedIn, QuickBooks, Slack, WooCommerce).
  18. `Private Integrations` (`/settings/private-integrations`) — Tokens de API privados com escopos granulares (`scopes`) e rotação segura protegida pelo `crypto-shield.ts` do Kore-Base.
  19. `Tags` (`/settings/tags`) — CRUD, busca, contagem de uso e mesclagem de tags.
  20. `Labs` [New] (`/settings/labs`) — Feature flags para habilitar/desabilitar recursos Beta por sub-conta.
  21. `Audit Logs` (`/settings/audit/logs`) — Trilha completa de auditoria (quem fez, ação, módulo, registro, antes/depois, IP e data/hora — integrado nativamente à auditoria do Kore-Base).
  22. `Brand Boards` (`/marketing/brand-boards`) — Atalho direto para identidade visual da sub-conta.

---

## 5. Visão de Agência (`Agency View` — `/v2/agency/*`)
Acessada ao clicar em `Switch to Agency View` no seletor do topo da sidebar (exclusiva para usuários com papel `AGENCY_ADMIN` / `AGENCY_USER`):
1. `Agency Launchpad` — onboarding da agência (Stripe Connect, White-Label Domain, Equipe).
2. `Agency Dashboard` — MRR, total de sub-contas ativas, churn, receita SaaS e rebilling de uso (telefonia, e-mail, IA).
3. `Prospecting` — geração de leads B2B para a agência com relatórios de auditoria.
4. `Sub-Accounts` — listagem, busca, criação de novas sub-contas (em branco ou a partir de um Snapshot), pausa/suspensão, limites e botão `Switch to Sub-Account`.
5. `Account Snapshots` — criação, atualização, compartilhamento e instalação de pacotes completos de templates (`Snapshots` iguais ao toolkit de 63 ativos do onboarding!).
6. `SaaS Configurator` — planos SaaS (Starter, Unlimited, Pro), preços, trial, limites de recursos, rebilling com markup (1.5x, 2x, etc.) e snapshot vinculado ao plano.
7. `Reselling` — revenda de add-ons (WhatsApp, WordPress, Yext/Listings, AI Employee).
8. `App Marketplace` (escopo de agência).
9. `Affiliate Portal` / `Partners`.
10. `Agency Settings` — Company (White-Label Logo, Custom CSS/JS, Domínio personalizado), Team (administradores da agência), Billing, Stripe, Email/Phone Rebilling, Custom Menu Links (criar links/iframes extras na sidebar das sub-contas), Audit Logs e API Keys.

---

## 6. Roadmap de Implementação em 12 Sprints (Tarefas Estruturadas para Execução e Cowork 24/7)

Todas as entregas manterão **build 100% limpo (`npm run build` + `tsc`)**, **isolamento multi-tenant (`agency_id` + `location_id`)**, **segurança `crypto-shield`** e **traduções completas nos 3 idiomas do Kore-Base (`pt-BR`, `es`, `en`)**.

| Sprint | Código | Escopo Técnico Completo | Critério de Pronto (DoD) |
| :--- | :--- | :--- | :--- |
| **Sprint 01** | `S01-MULTI-TENANT-DB` | Schema PostgreSQL base: `agencies`, `locations` (sub-contas), `location_members` (permissões granulares por módulo), `wallets` & `wallet_transactions` (créditos `$2` + `$15` + recarga), `snapshots` e adaptação do RBAC/Auth/Audit do Kore-Base + dicionário base i18n (`pt-BR`, `es`, `en`). | Tabelas criadas, API multi-tenant isolada por `x-location-id`, seeds iniciais e testes passando. |
| **Sprint 02** | `S02-GLOBAL-SHELL` | Shell idêntico ao GoHighLevel v2 em `apps/admin`: Sidebar escura colapsável, Location Switcher com busca/pin/home e `Switch to Agency View`, Command Palette (`Ctrl+K`), Popover verde `Quick Actions` (6 ações), Header global com Wallet Pill, Web Dialer drawer, Ask AI drawer, Changelog drawer, Notifications, Support, Profile Menu (QR Code, Login As, Idioma, Signout) e Top Sub-Nav dinâmico. | Navegação fluida em todas as 18 rotas de sub-conta + rotas de Agency View nos 3 idiomas. |
| **Sprint 03** | `S03-ONBOARDING-AI` | Fluxo 100% igual para contas novas (`/ask-ai`): 4 perguntas iniciais com `Change`, tela animada `Setting up your account` instalando os 63 ativos (17 categorias) + modal accordion `See what we added`, crédito inicial `$2`, painel direito de `Wallet Credits (1/4..4/4)` e os 3 Quick Wins interativos (Contact, Calendar `Discovery Call` destravando `+$15`, Pipeline `Sales`). | Novo cliente completa o onboarding real criando ativos no banco e subindo carteira para `$17.00`. |
| **Sprint 04** | `S04-DASHBOARD-CONTACTS` | **Dashboard** multi-painel com `Edit dashboard` (galeria de widgets), `Dashboard summary` IA, sticky notes, filtros de período e os 10 widgets reais + **Contacts** completo (`Smart Lists`, filtros dinâmicos, colunas customizáveis, `Bulk Actions`, `Tasks`, `Companies`, `Restore` e Ficha 360º de 3 colunas). | CRUD completo, importação/exportação CSV, Smart Lists dinâmicas e gráficos alimentados pela API. |
| **Sprint 05** | `S05-OPPORTUNITIES-CALENDARS` | **Opportunities** (`Kanban` drag-and-drop, `List`, `Forecast`, `Pipelines` CRUD, `Manage fields`, `Bulk Actions`) + **Calendars** (`Calendar view` dia/semana/mês, `Appointment list view`, `Calendar settings` com grupos, tipos Personal/Round Robin/Class/Service e página pública de booking `/widget/booking/:slug` em `apps/web`). | Agendamento público funcional gerando contato + appointment + oportunidade no Kanban. |
| **Sprint 06** | `S06-CONVERSATIONS-OMNICHANNEL` | **Conversations** completo: Inbox unificada 3 colunas (`Team inbox`, `Unread/All/Recent/Starred`), composer multi-canal (Email via `mail-service`, SMS/WhatsApp/WebChat/Internal Comment), agendamento de mensagens, `Manual Actions` (power dialer/fila), `Snippets`, `Trigger Links` e `Analytics`. | Envio/recebimento real persistido na thread do contato com atualização em tempo real e painel lateral 360º. |
| **Sprint 07** | `S07-PAYMENTS-COMMERCE` | **Payments** completo (todas as 11 abas): `Invoices & Estimates`, `Documents & Contracts` (com assinatura digital), `Orders`, `Subscriptions`, `Payment Links`, `Transactions`, `Products`, `Coupons`, `Gift Cards`, `Settings` e `Integrations` (webhooks/gateways criptografados via `crypto-shield`). | Emissão de fatura, proposta assinável, link de pagamento e checkout público funcionais. |
| **Sprint 08** | `S08-AUTOMATION-WORKFLOWS` | **Automation** completo: `Workflows` (pastas, receitas do snapshot, Visual Node Canvas Builder com Triggers, Actions, If/Else, Wait, Webhook, IA, Goal) + motor de execução assíncrono em `apps/api/src/infra/queue-cache.ts` + `Overview` e `Global Workflow Settings`. | Workflows publicados executam de ponta a ponta ao criar contato/agendamento/tag/oportunidade, com logs por nó. |
| **Sprint 09** | `S09-AI-STUDIO-AGENTS` | **AI Agents** (8 abas: `Managed Agents` com os 9 use cases, `Voice AI`, `Conversation AI`, `Knowledge Base`, `Agent Templates`, `Content AI`, `Agent Logs`, `AI Usage` debitando da Wallet conectado ao `llm-gateway.ts`) + **AI Studio Beta (`let's vibe`)**. | Agentes conversacionais operacionais usando `llm-gateway.ts` com RAG da Knowledge Base e logs/custos auditados. |
| **Sprint 10** | `S10-MARKETING-SITES` | **Marketing** (9 abas: `Social Planner`, `Emails`, `Snippets`, `Countdown Timers`, `Trigger Links`, `Affiliate Manager`, `Brand Boards`, `Ad Manager`, `Prospecting`) + **Sites** (13 abas: `Funnels`, `Websites`, `Stores`, `Webinars`, `Analytics`, `Blogs`, `WordPress`, `Client Portal`, `Forms`, `Surveys`, `Quizzes`, `Chat Widget`, `QR Codes`) + renderização pública em `apps/web`. | Builders visuais de páginas, forms, surveys, quizzes e chat widget publicáveis e capturando leads reais. |
| **Sprint 11** | `S11-MEMBERSHIPS-MEDIA-REP-REP` | **Memberships** (`Client Portal`, `Courses`, `Communities`, `Credentials`/Certificados, `Gokollab`) + **Media Storage** (`storage-service.ts`) + **Reputation** (7 abas incluindo `Video Testimonials` e `Widgets`) + **Reporting** (7 abas de relatórios) + **App Marketplace** (catálogo, filtros, apps instalados e webhooks). | Portal do aluno/comunidade, biblioteca de mídia, gestão de avaliações, relatórios e marketplace operacionais. |
| **Sprint 12** | `S12-SETTINGS-AGENCY-VIEW` | **Settings da Sub-conta** (todas as 22 telas: `MY BUSINESS`, `BUSINESS SERVICES`, `OTHER SETTINGS`, Custom Objects/Fields/Values, Lead Scoring, Domains, Private Integrations com `crypto-shield`, Tags, Labs, Audit Logs) + **Agency View completa** (`Sub-Accounts`, `Snapshots`, `SaaS Configurator`, `Reselling`, `Custom Menu Links`, `White-Label`). | Plataforma 100% completa (Sub-conta + Agência), auditada, traduzida (`pt-BR`, `es`, `en`) e validada em build/testes. |
