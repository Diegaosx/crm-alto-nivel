# Plano Mestre de Clonagem — CRM Alto Nível (Base Kore-Base / Padrão GoHighLevel v2)

## 1. Visão Geral e Premissas
- **Repositório alvo:** `Diegaosx/crm-alto-nivel` (clonado de `Diegaosx/Kore-Base`).
- **Conta de referência (GoHighLevel):** Sub-account / Location `diAa14bSgnmqrh5gxEml` (`https://app.gohighlevel.com/v2/location/diAa14bSgnmqrh5gxEml/`).
- **Objetivo:** Reproduzir com fidelidade de layout, navegação, menus, header, rodapé/settings e funcionalidades toda a experiência do GoHighLevel v2, mantendo a arquitetura e blindagem de segurança do **Kore-Base** (`apps/admin`, `apps/api`, `apps/web`, `packages/shared`, PostgreSQL, RBAC, 2FA/MFA, OAuth, Crypto Shield).
- **Idiomas (i18n):** Manter exclusivamente os 3 idiomas já suportados no Kore-Base (`pt-BR`, `es`, `en`). Outros idiomas ficam fora do escopo inicial.

---

## 2. Arquitetura de Layout Global (Shell 100% GoHighLevel)
- **Sidebar Esquerda Fixa (colapsável):**
  - Seletor de conta / Sub-account Switcher no topo (`Click here to switch`).
  - Campo de busca rápida (`Search` / `Ctrl+K`).
  - Lista principal de módulos (na ordem exata do GoHighLevel).
  - Separador inferior com `Settings` (fixo no rodapé da sidebar).
- **Header Superior Fixo:**
  - Botão de ações rápidas / `Quick Actions` (`+`).
  - Ícone de discador / Phone (`Dialer`).
  - Ícone de Ask AI / Assistente.
  - Central de notificações (sino com badge).
  - Ajuda / Suporte (`?`).
  - Menu de perfil do usuário (avatar, iniciais, perfil, status de disponibilidade, idioma, logout).
- **Sub-menu Contextual (Sub-navigation bar):**
  - Barra horizontal superior dentro de cada módulo com abas exatas do GoHighLevel.
- **Rodapé:**
  - Manter `Settings` ancorado na base da sidebar e barra discreta de versão/status apenas onde aplicável.

---

## 3. Inventário Completo de Menus, Submenus e Páginas (Checklist de Auditoria)

Status: `[ ]` Pendente de auditoria na conta live | `[x]` Auditado e confirmado | `[~]` Em implementação

### Fase 0 — Fundação, Shell, Onboarding Inicial e Multi-Tenant (Kore-Base)
- [ ] Adaptar `apps/admin` para o shell visual do GoHighLevel (Sidebar + Header + Sub-nav + Tema claro/escuro opcional).
- [ ] Modelar `workspaces` / `locations` (sub-contas) no PostgreSQL com isolamento por `location_id`.
- [ ] Integrar RBAC do Kore-Base aos papéis de agência/sub-conta (`Agency Admin`, `Location Admin`, `User`, `Client`).
- [ ] Atualizar `packages/shared/src/i18n.ts` com chaves de menu para `pt-BR`, `es` e `en`.
- [x] **Onboarding Conversacional (`ask-ai`) auditado** (fluxo para clientes novos):
  - Pergunta 1: Como pretende usar a plataforma (`SaaS business`, etc.).
  - Pergunta 2: Nicho / indústria de foco (ex.: `Real estate`) para seleção de templates.
  - Pergunta 3: Quantos clientes gerencia ou espera gerenciar (ex.: `50+`).
  - Pergunta 4: Ferramentas usadas hoje (ex.: Calendly, WordPress, ClickFunnels, Mailchimp, ActiveCampaign, Wix, HubSpot, Squarespace, busca de ferramentas ou `Skip`).
- [x] **Tela de Provisionamento Automático (`Setting up your account`) auditada:**
  - Card central com ícone de destaque, título, status em tempo real e contador total de ativos adicionados (ex.: `63 assets added`).
  - Seção `READING YOUR ANSWERS`: confirmação do nicho escolhido.
  - Seção `INSTALLING YOUR <NICHO> TOOLKIT`: checklist progressivo com contagem de itens instalados (Email templates, Text & email templates, Workflow automations, Funnels & websites, Forms, expansível com `See 12 more`).
  - Seção `FUNDING YOUR WALLET`: crédito inicial de boas-vindas adicionado à carteira.
  - Barra de progresso linear inferior em tom roxo até conclusão.

### Fase 1 — Core CRM & Atendimento
1. **Launchpad** (`/launchpad`)
   - [ ] Checklist de onboarding e conexões rápidas (Google, Facebook/Instagram, Chat Widget, Stripe, WhatsApp, App Mobile).
2. **Dashboard** (`/dashboard`)
   - [ ] Widgets configuráveis: Opportunities, Pipeline Value, Conversion Rate, Funnel, Stages Distribution, Tasks, Manual Actions, Lead Source Report, Google Analytics / Ads / Meta Ads.
3. **Conversations** (`/conversations`)
   - [ ] Sub-abas: `Conversations`, `Manual Actions`, `Templates (Snippets)`, `Trigger Links`.
   - [ ] Inbox unificada (3 colunas): Lista de conversas (filtros: Unread, Recents, Starred, All + filtros avançados), Thread central (SMS, Email, WhatsApp, IG DM, FB Messenger, Web Chat, Calls), Painel direito de dados do contato/tarefas/notas/oportunidades.
4. **Calendars** (`/calendars`)
   - [ ] Sub-abas: `Calendar View` (dia/semana/mês), `Appointment List View`, `Calendar Settings` (grupos, tipos de evento: Unassigned, Round Robin, Collective, Service Calendar, Class Booking).
5. **Contacts** (`/contacts`)
   - [ ] Sub-abas: `Smart Lists`, `Bulk Actions`, `Restore`, `Tasks`, `Companies`, `Manage Smart Lists`.
   - [ ] Ficha completa do contato: detalhes, campos personalizados, tags, DND, atividade/timeline, notas, tarefas, agendamentos, oportunidades, faturas/pagamentos, documentos.
6. **Opportunities** (`/opportunities`)
   - [ ] Sub-abas: `Opportunities` (Kanban drag-and-drop + List View), `Pipelines` (criação/edição de estágios, cores, ordem), `Bulk Actions`.
   - [ ] Filtros por pipeline, responsável, status (`Open`, `Won`, `Lost`, `Abandoned`), tags e valor.

### Fase 2 — Receita, Marketing & Conteúdo
7. **Payments** (`/payments`)
   - [ ] Sub-abas: `Invoices & Estimates`, `Documents & Contracts`, `Orders`, `Subscriptions`, `Payment Links`, `Transactions`, `Products`, `Coupons`, `Settings`, `Integrations`.
8. **AI Agents** (`/ai-agents`)
   - [ ] Sub-abas: `Getting Started`, `Voice AI`, `Conversation AI`, `Knowledge Base`, `Agent Templates`.
9. **Marketing** (`/marketing`)
   - [ ] Sub-abas: `Social Planner`, `Emails` (Campaigns / Templates), `Templates` (SMS/Email), `Trigger Links`, `Affiliate Manager`, `Brand Boards`, `Ad Manager`.
10. **Automation** (`/automation`)
    - [ ] Sub-abas: `Workflows` (builder visual de nós: triggers, conditions, actions, waits, goals), `Global Workflow Settings`, `Campaigns` (legado/opcional), `Triggers` (legado/opcional).
11. **Sites** (`/sites`)
    - [ ] Sub-abas: `Funnels`, `Websites`, `Stores`, `Webinars`, `WordPress`, `Client Portal`, `Forms`, `Surveys`, `Quizzes`, `Chat Widget`, `QR Codes`, `URL Redirects`, `Blogs`.
12. **Memberships** (`/memberships`)
    - [ ] Sub-abas: `Client Portal`, `Courses` (Products, Offers, Analytics, Settings), `Communities`, `Certificates`, `Gokollab`.
13. **Media Storage** (`/media-storage`)
    - [ ] Biblioteca de mídia com pastas, upload (S3/R2 via `storage-service.ts`), busca e pré-visualização.
14. **Reputation** (`/reputation`)
    - [ ] Sub-abas: `Overview`, `Requests`, `Reviews`, `Widgets`, `Listings`, `Settings`.
15. **Reporting** (`/reporting`)
    - [ ] Sub-abas: `Google Ads`, `Facebook Ads`, `Attribution Report`, `Call Reporting`, `Agent Reporting`, `Appointment Reporting`, `Audit Logs`.
16. **App Marketplace** (`/marketplace`)
    - [ ] Catálogo de integrações/apps conectados (webhooks, API keys, apps de terceiros).

### Fase 3 — Settings (Rodapé da Sidebar)
17. **Settings** (`/settings`)
    - [ ] `My Profile` (dados, assinatura, disponibilidade, calendário pessoal, senha, 2FA).
    - [ ] `Business Profile` (dados da empresa, endereço, timezone, branding, missed call text-back).
    - [ ] `My Staff` / `Team` (usuários, permissões granulares por módulo).
    - [ ] `Billing` (plano, uso, créditos).
    - [ ] `Opportunities & Pipelines`.
    - [ ] `Automation`.
    - [ ] `Calendars`.
    - [ ] `Email Services` (SMTP/Mailgun/domínio dedicado).
    - [ ] `Phone System` (números, pools, gravação, voicemail).
    - [ ] `WhatsApp`.
    - [ ] `Conversation Providers`.
    - [ ] `Objects` / `Custom Fields` / `Custom Values`.
    - [ ] `Manage Scoring` (Lead Scoring).
    - [ ] `Domains & URL Redirects`.
    - [ ] `Media`.
    - [ ] `Tags`.
    - [ ] `Labs` (beta features).
    - [ ] `Audit Logs`.
    - [ ] `Integrations` (Google, Meta, Stripe, QuickBooks, Shopify, Slack, etc.).
    - [ ] `API Keys` / `Private Integrations`.

---

## 4. Estratégia de Execução com Extensão + Cowork
1. **Auditoria progressiva via Chrome conectado:** Percorrer cada menu da conta `diAa14bSgnmqrh5gxEml` assim que o dashboard concluir o carregamento, registrando capturas e árvore de sub-abas reais para validar 100% de fidelidade.
2. **Construção modular no `Diegaosx/crm-alto-nivel`:**
   - Reaproveitar `apps/api/src/security/crypto-shield.ts`, autenticação, 2FA e driver PostgreSQL do Kore-Base.
   - Criar migrations SQL incrementais em `apps/api/src/db/`.
   - Implementar cada módulo verticalmente (API + Shared Types + Admin UI + i18n `pt-BR/es/en`).
3. **Validação contínua:** Build TypeScript/Vite e commit atômico por fase concluída.
